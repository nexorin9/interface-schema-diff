/**
 * demo 子命令
 * 使用内置示例报文演示完整比对流程
 */

import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import { parseSync } from '../../parsers/ParserFactory';
import { FieldNormalizer } from '../../engine/FieldNormalizer';
import { SchemaDiffEngine } from '../../engine/SchemaDiffEngine';
import { ReporterFactory } from '../../reporters/ReporterFactory';
import { PROJECT_NAME } from '../../index';

export function createDemoCommand(): Command {
  const command = new Command('demo');
  command
    .description('使用内置示例报文演示完整比对流程')
    .option('--output <path>', '输出目录', 'output/demo')
    .option('--format <formats>', '输出格式，逗号分隔', 'cli,json,csv');

  return command;
}

/**
 * 获取内置示例报文
 */
function getBuiltInMessages(): { hl7: string; xml: string; json: string } {
  // HL7 报文示例
  const hl7 = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5
PID|||P12345678^HOSPITAL_A||演示患者^DEMO^PATIENT||19850115|M|||演示地址^Demo^City^CN||13800138000
ORC|RE|ORD001^HOSPITAL_A|ORD002^HOSPITAL_B|CBC^血常规^LAB|||SC||20260607100000|||||||||||||||F
OBR|1|ORD001^HOSPITAL_A|ORD002^HOSPITAL_B|CBC^血常规^LAB|||20260607100000|||||||||||||||F|||||||常规体检
OBX|1|NM|WBC^白细胞计数^LAB||6.5|10^9/L|4.0-10.0|N|||F|||20260607110000
OBX|2|NM|RBC^红细胞计数^LAB||4.8|10^12/L|4.0-5.5|N|||F|||20260607110000
OBX|3|NM|HGB^血红蛋白^LAB||145|g/L|120-160|N|||F|||20260607110000
OBX|4|NM|PLT^血小板计数^LAB||220|10^9/L|100-300|N|||F|||20260607110000`;

  // XML 报文示例
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<LisOrderMessage>
  <MessageID>DEMO2025060700001</MessageID>
  <MessageTime>2025-06-07T12:00:00</MessageTime>
  <Patient>
    <PatientID>P12345678</PatientID>
    <PatientName>演示患者</PatientName>
    <Gender>男</Gender>
    <DateOfBirth>1985-01-15</DateOfBirth>
  </Patient>
  <Orders>
    <Order>
      <OrderID>ORD001</OrderID>
      <OrderCode>CBC</OrderCode>
      <OrderName>血常规检查</OrderName>
      <SpecimenType>全血</SpecimenType>
    </Order>
  </Orders>
  <Results>
    <Result>
      <TestCode>WBC</TestCode>
      <TestName>白细胞计数</TestName>
      <ResultValue>6.8</ResultValue>
      <ResultUnit>10^9/L</ResultUnit>
    </Result>
    <Result>
      <TestCode>RBC</TestCode>
      <TestName>红细胞计数</TestName>
      <ResultValue>4.9</ResultValue>
      <ResultUnit>10^12/L</ResultUnit>
    </Result>
  </Results>
</LisOrderMessage>`;

  // JSON 报文示例
  const json = `{
  "messageId": "DEMO2025060700002",
  "messageType": "DiagnosticReport",
  "timestamp": "2025-06-07T12:00:00",
  "patient": {
    "patientId": "P12345678",
    "patientName": "演示患者"
  },
  "orders": [
    {
      "orderId": "ORD001",
      "orderCode": "CBC",
      "orderName": "血常规检查"
    }
  ],
  "results": [
    {
      "testCode": "WBC",
      "testName": "白细胞计数",
      "resultValue": "7.0",
      "resultUnit": "10^9/L"
    },
    {
      "testCode": "HGB",
      "testName": "血红蛋白",
      "resultValue": "150",
      "resultUnit": "g/L"
    }
  ]
}`;

  return { hl7, xml, json };
}

/**
 * 执行演示
 */
export async function runDemo(options: { output: string; format: string }): Promise<void> {
  console.log('========== 演示模式 ==========\n');
  console.log('使用内置示例报文演示完整比对流程...\n');

  // 确保输出目录存在
  if (!fs.existsSync(options.output)) {
    fs.mkdirSync(options.output, { recursive: true });
  }

  // 获取内置示例报文
  const messages = getBuiltInMessages();

  // 保存示例报文到输出目录
  const testDataDir = path.join(options.output, 'test-data');
  if (!fs.existsSync(testDataDir)) {
    fs.mkdirSync(testDataDir, { recursive: true });
  }

  fs.writeFileSync(path.join(testDataDir, 'demo-message.hl7'), messages.hl7);
  fs.writeFileSync(path.join(testDataDir, 'demo-message.xml'), messages.xml);
  fs.writeFileSync(path.join(testDataDir, 'demo-message.json'), messages.json);

  console.log('已生成示例报文文件到:', testDataDir);
  console.log('  - demo-message.hl7');
  console.log('  - demo-message.xml');
  console.log('  - demo-message.json\n');

  // 解析 HL7 vs XML
  console.log('比对演示: HL7 报文 vs XML 报文\n');
  const parsedHL7 = parseSync(messages.hl7);
  const parsedXML = parseSync(messages.xml);

  if (!parsedHL7.isValid) {
    console.log('HL7 解析警告:', parsedHL7.warnings.join(', '));
  }
  if (!parsedXML.isValid) {
    console.log('XML 解析警告:', parsedXML.warnings.join(', '));
  }

  // 标准化字段
  const normalizerHL7 = new FieldNormalizer({ systemId: 'HIS' });
  const normalizerXML = new FieldNormalizer({ systemId: 'LIS' });
  const resultHL7 = normalizerHL7.normalize(parsedHL7);
  const resultXML = normalizerXML.normalize(parsedXML);
  const fieldsHL7 = resultHL7.fields;
  const fieldsXML = resultXML.fields;

  // 执行比对
  const engine = new SchemaDiffEngine({
    systemAId: 'HIS',
    systemBId: 'LIS',
    aliasMap: {},
    enableFuzzyMatching: true,
    fuzzyThreshold: 0.7,
    detectExtraFields: true,
    detectMissingFields: true,
  });

  const diffResult = engine.detectDiff(fieldsHL7, fieldsXML);

  // 解析输出格式
  const formats = ReporterFactory.parseFormats(options.format);

  // 创建报告生成器工厂
  const factory = new ReporterFactory({
    formats,
    csvOptions: { outputDir: options.output },
    jsonOptions: { outputDir: options.output },
    cliOptions: { mode: 'verbose' },
  });

  // 生成报告
  await factory.generateAllReports(diffResult);

  // 输出结果摘要
  console.log('\n========== 演示比对结果 ==========');
  console.log(`HIS 字段数: ${diffResult.systemAFieldCount}`);
  console.log(`LIS 字段数: ${diffResult.systemBFieldCount}`);
  console.log(`发现差异: ${diffResult.summary.totalDiffs} 个`);
  console.log(`  - 高置信度: ${diffResult.summary.highConfidenceCount} 个`);
  console.log(`  - 中置信度: ${diffResult.summary.mediumConfidenceCount} 个`);
  console.log(`  - 低置信度: ${diffResult.summary.lowConfidenceCount} 个`);

  console.log('\n报告已输出到:', options.output);
  console.log('演示完成！');
}

/**
 * 注册 demo 子命令到主程序
 */
export function registerDemoCommand(program: Command): void {
  const demoCommand = createDemoCommand();
  demoCommand.action(async opts => {
    try {
      await runDemo({
        output: opts.output,
        format: opts.format,
      });
    } catch (error) {
      console.error('演示执行失败:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });
  program.addCommand(demoCommand);
}
