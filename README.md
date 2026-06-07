# Interface Schema Diff（接口字段口径差异对照生成器）

[![npm version](https://img.shields.io/npm/v/interface-schema-diff)](https://www.npmjs.com/package/interface-schema-diff)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)

## 项目概述

接口字段口径差异对照生成器 — 自动比对 HIS 与 LIS 等系统间接口报文字段口径差异，输出「字段口径矩阵」和可粘贴进工单的差异说明，减少信息科沟通成本。

### 核心痛点

- HIS 与 LIS 系统接口字段命名规则不同，沟通成本高
- 接口报文格式多样（HL7 v2.x、XML、JSON），统一管理困难
- 字段口径差异难以量化，排查问题周期长
- 接口文档与实际实现不一致，难以发现

### 解决方案

本工具提供：
- **多格式支持**：自动识别并解析 HL7 v2.x、XML、JSON 三种报文格式
- **智能对齐**：基于精确匹配、别名映射、模糊匹配多级字段对齐算法
- **差异量化**：明确区分编码差异、缺失字段、多余字段、口径歧义
- **多维报告**：CSV/JSON/CLI 彩色/工单文本多种输出格式
- **可追溯**：完整的比对历史记录管理

## 核心概念

### 字段口径

字段口径指同一业务含义的字段在不同系统中的具体实现方式差异，包括：
- **字段代码**：如 `PATIENT_ID` vs `PID`
- **编码体系**：如 `intra`（院内编码）vs `national`（国家标准编码）
- **数据格式**：如日期格式 `YYYY-MM-DD` vs `YYYYMMDD`

### 差异类型

| 差异类型 | 说明 | 置信度 |
|---------|------|--------|
| `CODE_MISMATCH` | 字段代码或编码体系不同 | 高/中 |
| `VALUE_DOMAIN_MISMATCH` | 字段值不同 | 中 |
| `MISSING_IN_SYSTEM` | 字段在目标系统中缺失 | 中/低 |
| `EXTRA_IN_SYSTEM` | 字段在目标系统中多余 | 中/低 |
| `AMBIGUOUS_MAPPING` | 字段映射关系不明确 | 低 |

### 置信度

- **高（HIGH）**：精确匹配字段发现的口径差异，可信度高
- **中（MEDIUM）**：通过别名或模糊匹配发现，可能需人工确认
- **低（LOW）**：模糊匹配阈值边缘结果，建议人工复核

## 技术栈

- **TypeScript / Node.js**：跨平台 CLI 开发
- **Commander**：CLI 框架
- **Chalk**：终端彩色输出
- **ts-jest**：单元测试
- **ESLint / Prettier**：代码规范

### 支持的报文格式

| 格式 | 说明 | 典型场景 |
|------|------|---------|
| HL7 v2.x | 医疗信息交换标准 | HIS↔ LIS检验申请/回报 |
| XML | 可扩展标记语言 | 传统接口、老系统集成 |
| JSON |轻量级数据格式 | FHIR、互联网医院 API |

## 目录结构

```
interface-schema-diff/
├── src/
│   ├── parsers/ # 报文解析器
│   │   ├── HL7Parser.ts   # HL7 v2.x 解析器
│   │   ├── XMLParser.ts   # XML 解析器
│   │   ├── JSONParser.ts # JSON 解析器
│   │   ├── ParserFactory.ts  # 解析器工厂（自动格式检测）
│   │   └── IParser.ts    # 统一解析器接口
│   ├── engine/           # 差异比对引擎
│   │   ├── SchemaDiffEngine.ts    # 核心比对引擎
│   │   ├── FieldNormalizer.ts    # 字段标准化
│   │   ├── DiffContextGenerator.ts # 差异上下文生成
│   │   └── HistoryRecorder.ts    # 比对历史记录
│   ├── reporters/        # 报告生成器
│   │   ├── CsvReporter.ts      # CSV 报告
│   │   ├── JsonReporter.ts     # JSON 报告
│   │   ├── CliReporter.ts     # CLI 彩色输出
│   │   └── TicketTextReporter.ts # 工单文本
│   ├── cli/             # CLI 命令
│   │   ├── commands/
│   │   │   ├── diff.ts        # diff 比对命令
│   │   │   ├── config-check.ts # 配置检查命令
│   │   │   ├── demo.ts        # 示例运行命令
│   │   │   └── history.ts # 历史记录命令
│   │   └── index.ts # CLI 主入口
│   └── config/          # 配置管理
│       ├── FieldSchemaConfig.ts  # 字段口径配置
│       ├── FieldAliasMap.ts      # 别名映射配置
│       └── ConfigWatcher.ts      # 配置热加载
├── config/              # 配置文件
│   ├── sample-field-schema.yaml  # 字段口径配置示例
│   ├── sample-alias-map.yaml     # 别名映射配置示例
│   └── webhook-config.yaml       # Webhook 配置示例
├── test-data/           # 测试数据
│   ├── demo-message.hl7  # HL7 示例报文
│   ├── demo-message.xml   # XML 示例报文
│   └── demo-message.json # JSON 示例报文
└── output/             # 输出目录
    ├── history/        # 比对历史记录
    └── demo/           # 示例输出
```

## 安装

### 环境要求

- Node.js >= 18.0.0
- npm >= 9.0.0

### 安装步骤

```bash
# 克隆项目
git clone <repository-url>
cd interface-schema-diff

# 安装依赖
npm install

# 构建项目
npm run build
```

## 配置说明

### 字段口径配置（field-schema.yaml）

定义标准字段和系统字段映射关系：

```yaml
version: "1.0.0"
description: "HIS-LIS 接口字段口径标准配置"

standardFields:
  - fieldCode: PATIENT_ID
    fieldName: 患者ID
    dataType: string
    codingSystem: intra
    required: true

systems:
  - systemId: HIS
    systemName: 医院信息系统
    fields:
      - fieldName: patient_id
        standardFieldCode: PATIENT_ID
```

### 别名映射配置（alias-map.yaml）

配置不同系统间的字段别名对应关系：

```yaml
version: "1.0.0"
description: "HIS-LIS 接口字段别名映射配置"

mappings:
  - id: alias-001
    sourceFieldCode: patient_id
    targetFieldCode: PID
    standardFieldCode: PATIENT_ID
    direction: bidirectional
    confidence: 0.95
```

### Webhook 配置（webhook-config.yaml）

配置差异告警 Webhook：

```yaml
webhook:
  url: "https://oapi.dingtalk.com/robot/send?access_token=xxx"
  enabled: true
  triggerConditions:
    - type: high_confidence_only
  retry:
    maxAttempts: 3
    intervalMs: 1000
```

## CLI 用法

### 主命令

```bash
interface-schema-diff --help
```

输出：
```
接口字段口径差异对照生成器 — 自动比对 HIS 与 LIS 等系统间接口报文字段口径差异

选项：
  -V, --version      显示版本号
  -h, --help         显示帮助信息
```

### 子命令

#### 1. diff -差异比对

```bash
# 单次比对
interface-schema-diff diff --system-a HIS --system-b LIS --input-a test-data/demo-message.hl7 --input-b test-data/demo-message.xml

# 指定输出格式
interface-schema-diff diff --system-a HIS --system-b LIS --input-a systemA.hl7 --input-b systemB.xml --output csv,json,cli

# 仅显示摘要
interface-schema-diff diff --system-a HIS --system-b LIS --input-a systemA.hl7 --input-b systemB.xml --summary

# 批量比对
interface-schema-diff diff --system-a HIS --system-b LIS --batch ./messages --suffix-a -his --suffix-b -lis

# 监控模式（配置文件变更自动重载）
interface-schema-diff diff --system-a HIS --system-b LIS --input-a systemA.hl7 --input-b systemB.xml --watch --config-dir ./config
```

**选项：**
| 选项 | 说明 | 默认值 |
|------|------|--------|
| `--system-a <name>` | 系统A名称（必需） | - |
| `--system-b <name>` | 系统B名称（必需） | - |
| `--input-a <path>` | 系统A报文文件路径 | - |
| `--input-b <path>` | 系统B报文文件路径 | - |
| `--output <formats>` | 输出格式，逗号分隔 | `cli` |
| `--output-dir <path>` | 输出目录 | `output` |
| `--alias <path>` | 别名映射配置文件路径 | - |
| `--summary` | 仅显示统计摘要 | false |
| `--verbose` | 显示完整差异列表 | false |
| `--batch <directory>` | 批量比对模式目录 | - |
| `--watch` | 监控配置文件变更 | false |

#### 2. config-check - 配置检查

```bash
# 检查字段口径配置
interface-schema-diff config-check --config config/sample-field-schema.yaml

# 检查别名映射配置
interface-schema-diff config-check --alias config/sample-alias-map.yaml
```

#### 3. demo - 示例运行

```bash
# 运行内置示例
interface-schema-diff demo
```

#### 4. history - 比对历史

```bash
# 查看历史记录列表
interface-schema-diff history

# 查看历史记录详情
interface-schema-diff history --detail <id>
```

## 示例场景

### 场景一：HL7 vs HL7 比对

```bash
interface-schema-diff diff \
  --system-a HIS \
  --system-b LIS \
  --input-a test-data/order-his.hl7 \
  --input-b test-data/order-lis.hl7 \
  --output cli \
  --verbose
```

输出示例：
```
========== 比对完成 ==========
系统A: HIS (12 个字段)
系统B: LIS (12 个字段)
发现差异: 3 个
  - 高置信度: 1 个
  - 中置信度: 2 个

差异详情：
[编码差异] patient_id vs PID
  说明：字段 "patient_id" 的编码不同（intra vs national）
  建议排查：确认两个系统是否使用了不同的编码体系
```

### 场景二：HL7 vs XML 比对

```bash
interface-schema-diff diff \
  --system-a HIS \
  --system-b LIS \
  --input-a test-data/demo-message.hl7 \
  --input-b test-data/demo-message.xml \
  --output csv,json \
  --output-dir output/hl7-vs-xml
```

### 场景三：批量比对

目录结构：
```
messages/
├── order-his.hl7
├── order-lis.hl7
├── result-his.hl7
└── result-lis.hl7
```

执行批量比对：
```bash
interface-schema-diff diff \
  --system-a HIS \
  --system-b LIS \
  --batch ./messages \
  --suffix-a -his \
  --suffix-b -lis \
  --output csv,json
```

## 架构图

```
                    ┌─────────────────┐
                    │   CLI 入口       │
                    │  (Commander)    │
                    └────────┬────────┘
                             │
          ┌─────────────────┼─────────────────┐
          │                 │                 │
          ▼                 ▼                 ▼
   ┌───────────┐    ┌───────────┐     ┌───────────┐
    │   diff │     │config-check│     │   demo   │
    └─────┬─────┘     └─────┬─────┘     └─────┬─────┘
          │ │                 │
          └────────┬────────┴────────┬────────┘
                   │                 │
                   ▼                 ▼
         ┌─────────────────┐  ┌─────────────────┐
         │  ParserFactory   │  │  ConfigLoader │
         │  (自动格式检测)   │  │  (YAML/JSON) │
         └────────┬────────┘  └─────────────────┘
                  │
      ┌─────────┼─────────┐
       │         │         │
       ▼         ▼         ▼
 ┌─────────┐ ┌───────┐ ┌─────────┐
  │ HL7解析器│ │XML解析器│ │JSON解析器│
  └────┬────┘ └───┬───┘ └────┬────┘
       │         │         │
       └─────────┼─────────┘
                 │
                 ▼
        ┌─────────────────┐
        │  FieldNormalizer │
        │   (字段标准化)    │
        └────────┬────────┘
                 │
                 ▼
       ┌─────────────────┐
        │ SchemaDiffEngine │
        │  (差异比对引擎)   │
        └────────┬────────┘
                 │
      ┌────────┴────────┐
       │                 │
       ▼                 ▼
 ┌───────────┐   ┌─────────────┐
  │DiffContext│   │HistoryRecord│
  │Generator │   │   (历史)    │
  └─────┬─────┘   └─────────────┘
        │
        ▼
  ┌─────────────────┐
  │ ReporterFactory │
  │  (报告生成器工厂) │
  └────────┬────────┘
          │
  ┌───────┼───────┬───────┬────────┐
  │       │       │       │        │
  ▼       ▼       ▼       ▼       ▼
┌─────┐ ┌─────┐ ┌─────┐ ┌──────┐ ┌────────┐
│ CSV │ │JSON │ │ CLI │ │Ticket│ │Webhook│
└─────┘ └─────┘ └─────┘ └──────┘ └────────┘
```

## API 引用

###核心类

#### SchemaDiffEngine

差异检测引擎核心类。

```typescript
import { SchemaDiffEngine } from 'interface-schema-diff';

const engine = new SchemaDiffEngine({
  systemAId: 'HIS',
  systemBId: 'LIS',
  aliasMap: { patient_id: 'PID' },
  enableFuzzyMatching: true,
  fuzzyThreshold: 0.7
});

const result = engine.detectDiff(fieldsA, fieldsB);
```

#### FieldNormalizer

字段标准化处理。

```typescript
import { FieldNormalizer } from 'interface-schema-diff';

const normalizer = new FieldNormalizer({ systemId: 'HIS' });
const normalized = normalizer.normalize(parsedMessage);
```

#### ReporterFactory

报告生成器工厂。

```typescript
import { ReporterFactory } from 'interface-schema-diff';

const factory = new ReporterFactory({
  formats: ['csv', 'json', 'cli'],
  csvOptions: { outputDir: './output' },
  jsonOptions: { outputDir: './output' },
  cliOptions: { mode: 'verbose' }
});

await factory.generateAllReports(diffResult);
```

### CLI 程序化调用

```typescript
import { runCLI } from 'interface-schema-diff';

runCLI(['node', 'interface-schema-diff', 'diff', '--system-a', 'HIS', '--system-b', 'LIS', ...]);
```

## 常见问题

### Q: 如何处理无法自动对齐的字段？

A: 使用别名映射配置文件（`--alias`）显式指定字段对应关系，工具会优先使用精确匹配，再使用别名匹配，最后才使用模糊匹配。

### Q: 批量比对如何配对文件？

A: 支持两种方式：
1. **自动配对**：文件名按 `{前缀}-{his/lis}.{扩展名}` 规则自动配对
2. **配置配对**：通过 `--pairing` 指定 YAML/JSON 配对配置文件

### Q: 如何忽略某些差异？

A: 在字段口径配置中使用 `ignorePatterns` 或设置 `confidence: 0` 标记为低优先级。

### Q: 支持哪些 HL7 消息类型？

A: 支持常见的 ORM^O01（检验申请）、ORU^R01（检验结果）、ADT^A01（患者登记）等。

## 开发指南

### 运行测试

```bash
# 运行所有测试
npm test

# 运行测试并生成覆盖率报告
npm test -- --coverage

# 运行特定测试文件
npx jest src/parsers/hl7-parser.test.ts
```

### 代码规范

```bash
# 运行 ESLint
npm run lint

# 自动修复
npm run lint:fix
```

### 构建

```bash
# TypeScript 编译
npm run build

# 直接运行（开发模式）
npm run dev
```

## 贡献指南

欢迎提交 Issue 和 Pull Request！

## 许可

ISC License

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAcqvbWW92zabJdCmN3CSwpsVM6sd` |