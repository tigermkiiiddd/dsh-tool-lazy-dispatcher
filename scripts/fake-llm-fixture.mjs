import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'

export const fixture = 'lazy-live-fixture.txt'
export const modelId = 'lazy-test-model'

function visibleTools(body) {
  return (body.tools ?? []).map(tool => tool.function?.name).filter(Boolean)
}

function textOf(content) {
  return typeof content === 'string' ? content
    : Array.isArray(content) ? content.map(block => block.text ?? '').join('\n') : ''
}

export async function startFakeModel() {
  const trace = []
  const errors = []
  const server = createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/v1/chat/completions') {
      res.writeHead(404).end()
      return
    }
    try {
      let raw = ''
      for await (const chunk of req) {
        raw += chunk
        assert.ok(raw.length < 2_000_000, 'Request exceeded fixture size limit')
      }
      const body = JSON.parse(raw)
      assert.equal(body.model, modelId)
      assert.ok(trace.length < 24, 'Unexpected request loop')
      const messages = body.messages ?? []
      const names = visibleTools(body)
      const markerPattern = /\bE2E_(DISCOVER|STABLE|OFF|ON|PINNED)\b/
      const lastUser = messages.findLastIndex(message => message.role === 'user' && markerPattern.test(textOf(message.content)))
      const marker = names.length === 0 ? 'AUX' : textOf(messages[lastUser]?.content).match(markerPattern)?.[1] ?? 'AUX'
      const results = messages.slice(lastUser + 1).filter(message => message.role === 'tool').map(m => textOf(m.content))
      const row = { marker, names, results, assistantTool: undefined }
      trace.push(row)

      let call
      let answer = marker + '_OK'
      if (marker === 'DISCOVER') {
        if (results.length === 0) {
          call = ['list_tools', { action: 'list' }]
        } else if (results.length === 1) {
          assert.match(results[0], /\bglob\b/i, 'Directory did not contain the folded glob tool')
          call = ['list_tools', { action: 'search', query: 'glob' }]
        } else if (results.length === 2) {
          assert.match(results[1], /glob[\s\S]*pattern/i, 'Search did not return glob usage and schema')
          call = ['get_tool_schema', { names: ['glob', 'fixture_no_such_tool'] }]
        } else if (results.length === 3) {
          assert.match(results[2], /"pattern"/, 'Schema inspection did not return glob parameters')
          assert.match(results[2], /fixture_no_such_tool[\s\S]*(error|not registered)/i, 'Missing tool was not reported')
          call = ['call_tool', { name: 'glob', arguments: { pattern: fixture } }]
        } else {
          assert.equal(results.length, 4)
          assert.match(results[3], new RegExp(fixture.replace('.', '\\.')), 'Proxy did not return the workspace file')
          assert.doesNotMatch(results[3], /Tool execution failed|UNKNOWN_TOOL/i)
        }
      } else if (marker === 'PINNED') {
        if (results.length === 0) call = ['glob', { pattern: fixture }]
        else {
          assert.equal(results.length, 1)
          assert.match(results[0], new RegExp(fixture.replace('.', '\\.')), 'Direct glob did not return the workspace file')
          assert.doesNotMatch(results[0], /Tool execution failed|UNKNOWN_TOOL/i)
        }
      } else if (marker === 'AUX') {
        // Session title helpers may make additional requests, but don't execute tools.
        assert.deepEqual(row.names, [], 'Unrecognized primary request')
        answer = 'Isolated test session'
      }
      if (call) {
        assert.ok(row.names.includes(call[0]), 'Fake model can only invoke an advertised tool: ' + call[0])
        row.assistantTool = call[0]
      }
      const id = 'chatcmpl-' + randomUUID()
      const common = { id, object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000), model: modelId }
      const output = call ? {
        role: 'assistant',
        tool_calls: [{ index: 0, id: 'call_' + randomUUID().replaceAll('-', ''), type: 'function',
          function: { name: call[0], arguments: JSON.stringify(call[1]) } }],
      } : { role: 'assistant', content: answer }
      const reason = call ? 'tool_calls' : 'stop'
      if (body.stream) {
        res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' })
        const chunk = data => res.write('data: ' + JSON.stringify({ ...common, ...data }) + '\n\n')
        chunk({ choices: [{ index: 0, delta: output, finish_reason: null }] })
        chunk({ choices: [{ index: 0, delta: {}, finish_reason: reason }] })
        chunk({ choices: [], usage: { prompt_tokens: 40, completion_tokens: 10, total_tokens: 50 } })
        res.end('data: [DONE]\n\n')
      } else {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ ...common, object: 'chat.completion', choices: [
          { index: 0, message: output, finish_reason: reason },
        ], usage: { prompt_tokens: 40, completion_tokens: 10, total_tokens: 50 } }))
      }
    } catch (error) {
      errors.push(error.message)
      res.writeHead(400, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: { type: 'fixture_assertion', message: error.message } }))
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    baseURL: 'http://127.0.0.1:' + server.address().port + '/v1', trace, errors,
    close() { server.close(); server.closeAllConnections() },
  }
}
