/**
 * 字段别名映射配置单元测试
 */

import {
  FieldAliasMapConfig,
  FieldAliasMapping,
  createEmptyAliasMapConfig,
  createFieldAliasMapping,
  CircularRefInfo,
} from './FieldAliasMap';
import {
  FieldAliasMapLoader,
  loadFieldAliasMap,
  checkCircularReferences,
} from './FieldAliasMapLoader';
import * as fs from 'fs';
import * as path from 'path';

// 测试数据目录
const TEST_DATA_DIR = path.join(__dirname, '../../test-data');
const SAMPLE_ALIAS_MAP_PATH = path.join(TEST_DATA_DIR, 'sample-alias-map-test.yaml');

describe('FieldAliasMap 配置结构', () => {
  test('createEmptyAliasMapConfig 创建空配置', () => {
    const config = createEmptyAliasMapConfig();

    expect(config.version).toBe('1.0.0');
    expect(config.description).toBe('字段别名映射配置');
    expect(config.mappings).toEqual([]);
    expect(config.systemGroups).toEqual([]);
  });

  test('createFieldAliasMapping 创建别名映射', () => {
    const mapping = createFieldAliasMapping('patient_id', 'PID', 'PATIENT_ID', 'bidirectional');

    expect(mapping.sourceFieldCode).toBe('patient_id');
    expect(mapping.targetFieldCode).toBe('PID');
    expect(mapping.standardFieldCode).toBe('PATIENT_ID');
    expect(mapping.direction).toBe('bidirectional');
    expect(mapping.confidence).toBe(0.95);
    expect(mapping.enabled).toBe(true);
    expect(mapping.id).toMatch(/^alias-patient_id-PID-/);
  });

  test('createFieldAliasMapping 默认参数', () => {
    const mapping = createFieldAliasMapping('order_no', 'ORDER_NO', 'ORDER_ID');

    expect(mapping.direction).toBe('unidirectional');
    expect(mapping.confidence).toBe(0.9);
  });
});

describe('FieldAliasMapLoader 加载器', () => {
  beforeAll(() => {
    // 创建测试用的配置文件
    if (!fs.existsSync(TEST_DATA_DIR)) {
      fs.mkdirSync(TEST_DATA_DIR, { recursive: true });
    }

    const testConfig = `
version: "1.0.0"
description: "测试配置"

mappings:
  - id: alias-001
    sourceFieldCode: patient_id
    targetFieldCode: PID
    standardFieldCode: PATIENT_ID
    direction: bidirectional
    confidence: 0.95
    enabled: true
    remark: "患者ID映射"

  - id: alias-002
    sourceFieldCode: order_no
    targetFieldCode: ORDER_NO
    standardFieldCode: ORDER_ID
    direction: unidirectional
    confidence: 0.9
    enabled: true
    remark: "申请单号映射"

  - id: alias-003
    sourceFieldCode: field_a
    targetFieldCode: field_b
    standardFieldCode: FIELD_COMMON
    direction: bidirectional
    enabled: true

systemGroups:
  - systemId: HIS
    systemName: 医院信息系统
    aliases:
      - patient_id
      - order_no
      - field_a

  - systemId: LIS
    systemName: 检验信息系统
    aliases:
      - PID
      - ORDER_NO
      - field_b
`;

    fs.writeFileSync(SAMPLE_ALIAS_MAP_PATH, testConfig, 'utf-8');
  });

  afterAll(() => {
    // 清理测试文件
    if (fs.existsSync(SAMPLE_ALIAS_MAP_PATH)) {
      fs.unlinkSync(SAMPLE_ALIAS_MAP_PATH);
    }
  });

  test('loadFromFile 加载 YAML 配置文件', async () => {
    const loader = new FieldAliasMapLoader();
    const result = await loader.loadFromFile(SAMPLE_ALIAS_MAP_PATH);

    expect(result.success).toBe(true);
    expect(result.config).not.toBeNull();
    expect(result.config!.mappings.length).toBe(3);
    expect(result.config!.systemGroups.length).toBe(2);
    expect(result.errors.length).toBe(0);
    expect(result.circularRefs.length).toBe(0);
  });

  test('loadFromFile 文件不存在时返回错误', async () => {
    const loader = new FieldAliasMapLoader();
    const result = await loader.loadFromFile('/non/existent/path.yaml');

    expect(result.success).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.config).toBeNull();
  });

  test('loadFromString 加载 JSON 字符串', async () => {
    const jsonContent = JSON.stringify({
      version: '1.0.0',
      description: 'JSON测试',
      mappings: [
        {
          id: 'alias-json-001',
          sourceFieldCode: 'test_field',
          targetFieldCode: 'TEST_FIELD',
          standardFieldCode: 'TEST_COMMON',
          direction: 'bidirectional',
          enabled: true,
        },
      ],
      systemGroups: [],
    });

    const loader = new FieldAliasMapLoader();
    const result = await loader.loadFromString(jsonContent, 'json');

    expect(result.success).toBe(true);
    expect(result.config!.mappings.length).toBe(1);
    expect(result.config!.mappings[0].sourceFieldCode).toBe('test_field');
  });

  test('validateConfig 验证配置完整性', () => {
    const loader = new FieldAliasMapLoader();

    // 有效配置
    const validConfig: FieldAliasMapConfig = {
      version: '1.0.0',
      mappings: [
        {
          id: 'alias-001',
          sourceFieldCode: 'field_a',
          targetFieldCode: 'field_b',
          standardFieldCode: 'FIELD_COMMON',
          direction: 'bidirectional',
          enabled: true,
        },
      ],
      systemGroups: [],
    };

    const validResult = loader.validateConfig(validConfig);
    expect(validResult.valid).toBe(true);
    expect(validResult.errors.length).toBe(0);

    // 空配置
    const invalidConfig: FieldAliasMapConfig = {
      version: '1.0.0',
      mappings: [],
      systemGroups: [],
    };

    const invalidResult = loader.validateConfig(invalidConfig);
    expect(invalidResult.valid).toBe(true); // 空数组只是警告，不是错误
    expect(invalidResult.warnings.length).toBeGreaterThan(0);
  });

  test('validateConfig 检测重复映射', () => {
    const loader = new FieldAliasMapLoader();

    const configWithDupes: FieldAliasMapConfig = {
      version: '1.0.0',
      mappings: [
        {
          id: 'alias-001',
          sourceFieldCode: 'field_a',
          targetFieldCode: 'field_b',
          standardFieldCode: 'FIELD_COMMON',
          direction: 'bidirectional',
          enabled: true,
        },
        {
          id: 'alias-002',
          sourceFieldCode: 'field_a',
          targetFieldCode: 'field_b',
          standardFieldCode: 'FIELD_COMMON',
          direction: 'bidirectional',
          enabled: true,
        },
      ],
      systemGroups: [],
    };

    const result = loader.validateConfig(configWithDupes);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings.some((w: string) => w.includes('重复映射'))).toBe(true);
  });

  test('toAliasMap 转换为简单映射表', () => {
    const loader = new FieldAliasMapLoader();

    const config: FieldAliasMapConfig = {
      version: '1.0.0',
      mappings: [
        {
          id: 'alias-001',
          sourceFieldCode: 'patient_id',
          targetFieldCode: 'PID',
          standardFieldCode: 'PATIENT_ID',
          direction: 'bidirectional',
          enabled: true,
        },
        {
          id: 'alias-002',
          sourceFieldCode: 'order_no',
          targetFieldCode: 'ORDER_NO',
          standardFieldCode: 'ORDER_ID',
          direction: 'unidirectional',
          enabled: true,
        },
        {
          id: 'alias-003',
          sourceFieldCode: 'disabled_field',
          targetFieldCode: 'DISABLED',
          standardFieldCode: 'DISABLED_COMMON',
          direction: 'bidirectional',
          enabled: false, // 禁用状态应该被忽略
        },
      ],
      systemGroups: [],
    };

    const aliasMap = loader.toAliasMap(config);

    // 双向映射应该有两个条目
    expect(aliasMap['patient_id']).toBe('PID');
    expect(aliasMap['PID']).toBe('patient_id'); // 反向

    // 单向映射只有一个条目
    expect(aliasMap['order_no']).toBe('ORDER_NO');
    expect(aliasMap['ORDER_NO']).toBeUndefined(); // 没有反向

    // 禁用的映射应该被忽略
    expect(aliasMap['disabled_field']).toBeUndefined();
  });

  test('getConfig 获取当前配置', () => {
    const loader = new FieldAliasMapLoader();

    expect(loader.getConfig()).toBeNull();
    expect(loader.getConfigPath()).toBeNull();

    // 加载配置后
    loader.loadFromFile(SAMPLE_ALIAS_MAP_PATH).then(() => {
      expect(loader.getConfig()).not.toBeNull();
      expect(loader.getConfigPath()).toBe(SAMPLE_ALIAS_MAP_PATH);
    });
  });
});

describe('循环引用检测', () => {
  test('检测无循环引用', () => {
    const mappings: FieldAliasMapping[] = [
      {
        id: 'alias-001',
        sourceFieldCode: 'field_a',
        targetFieldCode: 'field_b',
        standardFieldCode: 'FIELD_COMMON',
        direction: 'bidirectional',
        enabled: true,
      },
      {
        id: 'alias-002',
        sourceFieldCode: 'field_b',
        targetFieldCode: 'field_c',
        standardFieldCode: 'FIELD_COMMON2',
        direction: 'bidirectional',
        enabled: true,
      },
    ];

    const circularRefs = checkCircularReferences(mappings);
    expect(circularRefs.length).toBe(0);
  });

  test('检测直接循环引用 A->B->A', () => {
    const mappings: FieldAliasMapping[] = [
      {
        id: 'alias-001',
        sourceFieldCode: 'field_a',
        targetFieldCode: 'field_b',
        standardFieldCode: 'FIELD_COMMON',
        direction: 'bidirectional',
        enabled: true,
      },
      {
        id: 'alias-002',
        sourceFieldCode: 'field_b',
        targetFieldCode: 'field_a',
        standardFieldCode: 'FIELD_COMMON',
        direction: 'bidirectional',
        enabled: true,
      },
    ];

    const circularRefs = checkCircularReferences(mappings);
    expect(circularRefs.length).toBe(1);
    expect(circularRefs[0].fieldCodes).toContain('field_a');
    expect(circularRefs[0].fieldCodes).toContain('field_b');
  });

  test('检测间接循环引用 A->B->C->A', () => {
    const mappings: FieldAliasMapping[] = [
      {
        id: 'alias-001',
        sourceFieldCode: 'field_a',
        targetFieldCode: 'field_b',
        standardFieldCode: 'FIELD_COMMON',
        direction: 'bidirectional',
        enabled: true,
      },
      {
        id: 'alias-002',
        sourceFieldCode: 'field_b',
        targetFieldCode: 'field_c',
        standardFieldCode: 'FIELD_COMMON2',
        direction: 'bidirectional',
        enabled: true,
      },
      {
        id: 'alias-003',
        sourceFieldCode: 'field_c',
        targetFieldCode: 'field_a',
        standardFieldCode: 'FIELD_COMMON3',
        direction: 'bidirectional',
        enabled: true,
      },
    ];

    const circularRefs = checkCircularReferences(mappings);
    expect(circularRefs.length).toBe(1);
    expect(circularRefs[0].fieldCodes.length).toBe(3);
  });

  test('禁用的映射不参与循环引用检测', () => {
    const mappings: FieldAliasMapping[] = [
      {
        id: 'alias-001',
        sourceFieldCode: 'field_a',
        targetFieldCode: 'field_b',
        standardFieldCode: 'FIELD_COMMON',
        direction: 'bidirectional',
        enabled: false, // 禁用
      },
      {
        id: 'alias-002',
        sourceFieldCode: 'field_b',
        targetFieldCode: 'field_a',
        standardFieldCode: 'FIELD_COMMON',
        direction: 'bidirectional',
        enabled: true,
      },
    ];

    const circularRefs = checkCircularReferences(mappings);
    expect(circularRefs.length).toBe(0);
  });

  test('loadFieldAliasMap 便捷函数', async () => {
    // 创建临时测试文件
    const tempPath = path.join(TEST_DATA_DIR, 'temp-circular-test.yaml');
    const tempConfig = `
version: "1.0.0"
mappings:
  - id: alias-001
    sourceFieldCode: x
    targetFieldCode: y
    standardFieldCode: COMMON
    direction: bidirectional
    enabled: true
systemGroups: []
`;
    fs.writeFileSync(tempPath, tempConfig, 'utf-8');

    try {
      const result = await loadFieldAliasMap(tempPath);
      expect(result.success).toBe(true);
      expect(result.circularRefs.length).toBe(0);
    } finally {
      fs.unlinkSync(tempPath);
    }
  });
});

describe('loadFieldAliasMap 错误处理', () => {
  test('无效 JSON 格式', async () => {
    const loader = new FieldAliasMapLoader();
    const result = await loader.loadFromString('{ invalid json }', 'json');

    expect(result.success).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  test('无效 YAML 格式', async () => {
    const loader = new FieldAliasMapLoader();
    const result = await loader.loadFromString('invalid: yaml: content:', 'yaml');

    expect(result.success).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  test('缺少必需字段', async () => {
    const loader = new FieldAliasMapLoader();
    const result = await loader.loadFromString(
      JSON.stringify({
        version: '1.0.0',
        mappings: [
          {
            id: 'alias-001',
            // 缺少 sourceFieldCode 和 targetFieldCode
            standardFieldCode: 'TEST',
          },
        ],
      }),
      'json'
    );

    expect(result.success).toBe(false);
    expect(
      result.errors.some(
        (e: string) => e.includes('sourceFieldCode') || e.includes('targetFieldCode')
      )
    ).toBe(true);
  });
});
