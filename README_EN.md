# Interface Schema Diff (Interface Field Schema Discrepancy Generator)

[![npm version](https://img.shields.io/npm/v/interface-schema-diff)](https://www.npmjs.com/package/interface-schema-diff)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)

## Project Overview

Interface Field Schema Discrepancy Generator — automatically compares interface message field schema discrepancies between HIS, LIS, and other systems, outputting a "field schema matrix" and paste-ready work order descriptions, reducing communication costs for the IT department.

### Core Pain Points

- HIS and LIS systems use different field naming conventions, leading to high communication costs
- Interface message formats vary widely (HL7 v2.x, XML, JSON), making unified management difficult
- Field schema discrepancies are hard to quantify, extending troubleshooting cycles
- Interface documentation often doesn't match actual implementation, making issues hard to detect

### Solution

This tool provides:
- **Multi-format Support**: Automatically identifies and parses HL7 v2.x, XML, and JSON message formats
- **Smart Alignment**: Multi-level field alignment algorithm based on exact match, alias mapping, and fuzzy matching
- **Discrepancy Quantification**: Clearly distinguishes code discrepancies, missing fields, extra fields, and schema ambiguities
- **Multi-dimensional Reporting**: Multiple output formats including CSV/JSON/CLI color/work order text
- **Traceability**: Complete comparison history management

## Core Concepts

### Field Schema

Field schema refers to the differences in how fields with the same business meaning are implemented across different systems, including:
- **Field Code**: e.g., `PATIENT_ID` vs `PID`
- **Coding System**: e.g., `intra` (hospital internal code) vs `national` (national standard code)
- **Data Format**: e.g., date format `YYYY-MM-DD` vs `YYYYMMDD`

### Discrepancy Types

| Discrepancy Type | Description | Confidence |
|-----------------|-------------|-------------|
| `CODE_MISMATCH` | Field code or coding system differs | High/Medium |
| `VALUE_DOMAIN_MISMATCH` | Field values differ | Medium |
| `MISSING_IN_SYSTEM` | Field is missing in target system | Medium/Low |
| `EXTRA_IN_SYSTEM` | Field is extra in target system | Medium/Low |
| `AMBIGUOUS_MAPPING` | Field mapping relationship is unclear | Low |

### Confidence Levels

- **High (HIGH)**: Discrepancies found through exact field matching, high reliability
- **Medium (MEDIUM)**: Found through alias or fuzzy matching, may require manual confirmation
- **Low (LOW)**: Edge results from fuzzy matching threshold, recommend manual review

## Tech Stack

- **TypeScript / Node.js**: Cross-platform CLI development
- **Commander**: CLI framework
- **Chalk**: Terminal color output
- **ts-jest**: Unit testing
- **ESLint / Prettier**: Code standards

### Supported Message Formats

| Format | Description | Typical Scenario |
|--------|-------------|------------------|
| HL7 v2.x | Medical information exchange standard | HIS↔LIS lab order/result |
| XML | Extensible Markup Language | Traditional interfaces, legacy system integration |
| JSON | Lightweight data format | FHIR, Internet hospital API |

## Directory Structure

```
interface-schema-diff/
├── src/
│   ├── parsers/ # Message parsers
│   │   ├── HL7Parser.ts   # HL7 v2.x parser
│   │   ├── XMLParser.ts   # XML parser
│   │   ├── JSONParser.ts # JSON parser
│   │   ├── ParserFactory.ts  # Parser factory (auto format detection)
│   │   └── IParser.ts    # Unified parser interface
│   ├── engine/           # Discrepancy comparison engine
│   │   ├── SchemaDiffEngine.ts    # Core comparison engine
│   │   ├── FieldNormalizer.ts    # Field normalization
│   │   ├── DiffContextGenerator.ts # Discrepancy context generation
│   │   └── HistoryRecorder.ts    # Comparison history
│   ├── reporters/        # Report generators
│   │   ├── CsvReporter.ts      # CSV report
│   │   ├── JsonReporter.ts     # JSON report
│   │   ├── CliReporter.ts     # CLI color output
│   │   └── TicketTextReporter.ts # Work order text
│   ├── cli/             # CLI commands
│   │   ├── commands/
│   │   │   ├── diff.ts        # diff comparison command
│   │   │   ├── config-check.ts # config check command
│   │   │   ├── demo.ts        # demo command
│   │   │   └── history.ts # history command
│   │   └── index.ts # CLI main entry
│   └── config/          # Configuration management
│       ├── FieldSchemaConfig.ts  # Field schema configuration
│       ├── FieldAliasMap.ts      # Alias mapping configuration
│       └── ConfigWatcher.ts      # Config hot reload
├── config/              # Configuration files
│   ├── sample-field-schema.yaml  # Field schema config sample
│   ├── sample-alias-map.yaml     # Alias mapping config sample
│   └── webhook-config.yaml       # Webhook config sample
├── test-data/           # Test data
│   ├── demo-message.hl7  # HL7 sample message
│   ├── demo-message.xml   # XML sample message
│   └── demo-message.json # JSON sample message
└── output/             # Output directory
    ├── history/        # Comparison history
    └── demo/           # Demo output
```

## Installation

### Requirements

- Node.js >= 18.0.0
- npm >= 9.0.0

### Installation Steps

```bash
# Clone project
git clone <repository-url>
cd interface-schema-diff

# Install dependencies
npm install

# Build project
npm run build
```

## Configuration

### Field Schema Configuration (field-schema.yaml)

Define standard field and system field mapping relationships:

```yaml
version: "1.0.0"
description: "HIS-LIS Interface Field Schema Standard Configuration"

standardFields:
  - fieldCode: PATIENT_ID
    fieldName: Patient ID
    dataType: string
    codingSystem: intra
    required: true

systems:
  - systemId: HIS
    systemName: Hospital Information System
    fields:
      - fieldName: patient_id
        standardFieldCode: PATIENT_ID
```

### Alias Mapping Configuration (alias-map.yaml)

Configure field alias relationships between different systems:

```yaml
version: "1.0.0"
description: "HIS-LIS Interface Field Alias Mapping Configuration"

mappings:
  - id: alias-001
    sourceFieldCode: patient_id
    targetFieldCode: PID
    standardFieldCode: PATIENT_ID
    direction: bidirectional
    confidence: 0.95
```

### Webhook Configuration (webhook-config.yaml)

Configure discrepancy alert webhooks:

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

## CLI Usage

### Main Command

```bash
interface-schema-diff --help
```

Output:
```
Interface Field Schema Discrepancy Generator — Automatically compares interface message field schema discrepancies between HIS, LIS and other systems

Options:
  -V, --version      Show version number
  -h, --help         Show help information
```

### Subcommands

#### 1. diff - Discrepancy Comparison

```bash
# Single comparison
interface-schema-diff diff --system-a HIS --system-b LIS --input-a test-data/demo-message.hl7 --input-b test-data/demo-message.xml

# Specify output format
interface-schema-diff diff --system-a HIS --system-b LIS --input-a systemA.hl7 --input-b systemB.xml --output csv,json,cli

# Show summary only
interface-schema-diff diff --system-a HIS --system-b LIS --input-a systemA.hl7 --input-b systemB.xml --summary

# Batch comparison
interface-schema-diff diff --system-a HIS --system-b LIS --batch ./messages --suffix-a -his --suffix-b -lis

# Watch mode (auto-reload on config file change)
interface-schema-diff diff --system-a HIS --system-b LIS --input-a systemA.hl7 --input-b systemB.xml --watch --config-dir ./config
```

**Options:**
| Option | Description | Default |
|--------|-------------|---------|
| `--system-a <name>` | System A name (required) | - |
| `--system-b <name>` | System B name (required) | - |
| `--input-a <path>` | System A message file path | - |
| `--input-b <path>` | System B message file path | - |
| `--output <formats>` | Output formats, comma-separated | `cli` |
| `--output-dir <path>` | Output directory | `output` |
| `--alias <path>` | Alias mapping config file path | - |
| `--summary` | Show summary only | false |
| `--verbose` | Show full discrepancy list | false |
| `--batch <directory>` | Batch comparison mode directory | - |
| `--watch` | Watch for config file changes | false |

#### 2. config-check - Configuration Check

```bash
# Check field schema configuration
interface-schema-diff config-check --config config/sample-field-schema.yaml

# Check alias mapping configuration
interface-schema-diff config-check --alias config/sample-alias-map.yaml
```

#### 3. demo - Demo Run

```bash
# Run built-in demo
interface-schema-diff demo
```

#### 4. history - Comparison History

```bash
# View history list
interface-schema-diff history

# View history detail
interface-schema-diff history --detail <id>
```

## Example Scenarios

### Scenario 1: HL7 vs HL7 Comparison

```bash
interface-schema-diff diff \
  --system-a HIS \
  --system-b LIS \
  --input-a test-data/order-his.hl7 \
  --input-b test-data/order-lis.hl7 \
  --output cli \
  --verbose
```

Sample output:
```
========== Comparison Complete ==========
System A: HIS (12 fields)
System B: LIS (12 fields)
Discrepancies found: 3
  - High confidence: 1
  - Medium confidence: 2

Discrepancy Details:
[Code Discrepancy] patient_id vs PID
  Description: Field "patient_id" has different encoding (intra vs national)
  Suggested排查: Confirm whether the two systems use different coding systems
```

### Scenario 2: HL7 vs XML Comparison

```bash
interface-schema-diff diff \
  --system-a HIS \
  --system-b LIS \
  --input-a test-data/demo-message.hl7 \
  --input-b test-data/demo-message.xml \
  --output csv,json \
  --output-dir output/hl7-vs-xml
```

### Scenario 3: Batch Comparison

Directory structure:
```
messages/
├── order-his.hl7
├── order-lis.hl7
├── result-his.hl7
└── result-lis.hl7
```

Run batch comparison:
```bash
interface-schema-diff diff \
  --system-a HIS \
  --system-b LIS \
  --batch ./messages \
  --suffix-a -his \
  --suffix-b -lis \
  --output csv,json
```

## Architecture Diagram

```
                    ┌─────────────────┐
                    │   CLI Entry       │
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
         │  (Auto Format Detection) │  │  (YAML/JSON) │
         └────────┬────────┘  └─────────────────┘
                  │
      ┌─────────┼─────────┐
       │         │         │
       ▼         ▼         ▼
 ┌─────────┐ ┌───────┐ ┌─────────┐
  │ HL7 Parser│ │XML Parser│ │JSON Parser│
  └────┬────┘ └───┬───┘ └────┬────┘
       │         │         │
       └─────────┼─────────┘
                 │
                 ▼
        ┌─────────────────┐
        │  FieldNormalizer │
        │   (Field Normalization) │
        └────────┬────────┘
                 │
                 ▼
       ┌─────────────────┐
        │ SchemaDiffEngine │
        │  (Discrepancy Comparison Engine) │
        └────────┬────────┘
                 │
      ┌────────┴────────┐
       │                 │
       ▼                 ▼
 ┌───────────┐   ┌─────────────┐
  │DiffContext│   │HistoryRecord│
  │Generator │   │   (History) │
  └─────┬─────┘   └─────────────┘
        │
        ▼
  ┌─────────────────┐
  │ ReporterFactory │
  │  (Report Generator Factory) │
  └────────┬────────┘
          │
  ┌───────┼───────┬───────┬────────┐
  │       │       │       │        │
  ▼       ▼       ▼       ▼       ▼
┌─────┐ ┌─────┐ ┌─────┐ ┌──────┐ ┌────────┐
│ CSV │ │JSON │ │ CLI │ │Ticket│ │Webhook│
└─────┘ └─────┘ └─────┘ └──────┘ └────────┘
```

## API Reference

### Core Classes

#### SchemaDiffEngine

Core discrepancy detection engine class.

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

Field normalization processing.

```typescript
import { FieldNormalizer } from 'interface-schema-diff';

const normalizer = new FieldNormalizer({ systemId: 'HIS' });
const normalized = normalizer.normalize(parsedMessage);
```

#### ReporterFactory

Report generator factory.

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

### CLI Programmatic Invocation

```typescript
import { runCLI } from 'interface-schema-diff';

runCLI(['node', 'interface-schema-diff', 'diff', '--system-a', 'HIS', '--system-b', 'LIS', ...]);
```

## FAQ

### Q: How to handle fields that cannot be automatically aligned?

A: Use the alias mapping configuration file (`--alias`) to explicitly specify field correspondence. The tool will prioritize exact matching, then alias matching, and finally fuzzy matching.

### Q: How does batch comparison pair files?

A: Two methods are supported:
1. **Auto pairing**: File names are automatically paired by `{prefix}-{his/lis}.{extension}` rule
2. **Config pairing**: Specify YAML/JSON pairing config file via `--pairing`

### Q: How to ignore certain discrepancies?

A: Use `ignorePatterns` in the field schema configuration or set `confidence: 0` to mark as low priority.

### Q: Which HL7 message types are supported?

A: Supports common types like ORM^O01 (lab order), ORU^R01 (lab result), ADT^A01 (patient registration), etc.

## Development Guide

### Running Tests

```bash
# Run all tests
npm test

# Run tests with coverage report
npm test -- --coverage

# Run specific test file
npx jest src/parsers/hl7-parser.test.ts
```

### Code Standards

```bash
# Run ESLint
npm run lint

# Auto-fix
npm run lint:fix
```

### Build

```bash
# TypeScript compilation
npm run build

# Run directly (development mode)
npm run dev
```

## Contributing

Issues and Pull Requests are welcome!

## License

ISC License

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
