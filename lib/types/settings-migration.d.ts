import type { Context } from '@deepseek-ai/cordis';
type Mutation = {
    op: 'set';
    path: string[];
    value: boolean | string;
};
export declare function legacyMigrationOps(legacy: unknown, current: unknown): Mutation[];
/** Copy legacy fields from this same composed profile once. Never edits the old namespace. */
export declare function registerLegacyMigration(ctx: Context): void;
export {};
//# sourceMappingURL=settings-migration.d.ts.map