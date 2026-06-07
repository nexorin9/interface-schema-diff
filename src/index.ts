// interface-schema-diff
// 字段口径差异对照生成器

export const VERSION = '1.0.0';
export const PROJECT_NAME = 'interface-schema-diff';

// 导出核心模块
export { SchemaDiffEngine, createSchemaDiffEngine } from './engine/SchemaDiffEngine';
export { FieldNormalizer } from './engine/FieldNormalizer';
export { DiffContextGenerator } from './engine/DiffContextGenerator';
export { parse, parseSync, detectFormat, ParserFactory } from './parsers/ParserFactory';
export { ReporterFactory, createReporterFactory } from './reporters/ReporterFactory';
export { SchemaConfigLoader } from './config/SchemaConfigLoader';
export { FieldAliasMapLoader } from './config/FieldAliasMapLoader';

// 导出 CLI
export { createProgram, runCLI } from './cli';
export { createDiffCommand, runDiff } from './cli/commands/diff';
export { createConfigCheckCommand, runConfigCheck } from './cli/commands/config-check';
export { createDemoCommand, runDemo } from './cli/commands/demo';
