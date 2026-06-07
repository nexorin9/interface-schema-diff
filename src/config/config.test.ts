/**
 * 字段口径配置模块单元测试
 */

import {
  FieldSchemaConfig,
  FieldSchema,
  SystemSchema,
  createEmptyConfig,
} from './FieldSchemaConfig';
import { SchemaConfigLoader } from './SchemaConfigLoader';
import {
  SchemaConfigValidator,
  validateSchemaConfig,
  ValidationResult,
} from './SchemaConfigValidator';

describe('FieldSchemaConfig', () => {
  describe('createEmptyConfig', () => {
    it('should create empty config with default values', () => {
      const config = createEmptyConfig();
      expect(config.version).toBe('1.0.0');
      expect(config.description).toBe('字段口径配置');
      expect(config.standardFields).toEqual([]);
      expect(config.systems).toEqual([]);
    });
  });

  describe('FieldSchema structure', () => {
    it('should accept valid field schema', () => {
      const field: FieldSchema = {
        fieldCode: 'TEST_CODE',
        fieldName: '检验项目代码',
        description: '检验项目标准代码',
        dataType: 'code',
        codingSystem: 'national',
        length: 20,
        required: true,
      };

      expect(field.fieldCode).toBe('TEST_CODE');
      expect(field.dataType).toBe('code');
      expect(field.codingSystem).toBe('national');
      expect(field.required).toBe(true);
    });

    it('should allow optional enumValues', () => {
      const field: FieldSchema = {
        fieldCode: 'SEX',
        fieldName: '性别',
        description: '性别代码',
        dataType: 'code',
        codingSystem: 'national',
        enumValues: ['1', '2', '0'],
      };

      expect(field.enumValues).toEqual(['1', '2', '0']);
    });
  });

  describe('SystemSchema structure', () => {
    it('should accept valid system schema', () => {
      const system: SystemSchema = {
        systemId: 'LIS',
        systemName: '检验信息系统',
        systemType: 'lis',
        fields: [],
      };

      expect(system.systemId).toBe('LIS');
      expect(system.systemType).toBe('lis');
    });
  });
});

describe('SchemaConfigLoader', () => {
  describe('loadFromString', () => {
    it('should load valid JSON config', async () => {
      const loader = new SchemaConfigLoader();
      const jsonContent = JSON.stringify({
        version: '1.0.0',
        description: '测试配置',
        standardFields: [],
        systems: [],
      });

      const config = await loader.loadFromString(jsonContent, 'json');
      expect(config.version).toBe('1.0.0');
      expect(config.description).toBe('测试配置');
    });

    it('should throw error for invalid JSON', async () => {
      const loader = new SchemaConfigLoader();
      const invalidJson = '{ invalid json }';

      await expect(loader.loadFromString(invalidJson, 'json')).rejects.toThrow();
    });

    it('should return config via getConfig after loading', async () => {
      const loader = new SchemaConfigLoader();
      const jsonContent = JSON.stringify(createEmptyConfig());
      await loader.loadFromString(jsonContent, 'json');

      const config = loader.getConfig();
      expect(config).not.toBeNull();
      expect(config?.version).toBe('1.0.0');
    });

    it('should track config path', async () => {
      const loader = new SchemaConfigLoader();
      const jsonContent = JSON.stringify(createEmptyConfig());
      await loader.loadFromString(jsonContent, 'json');

      expect(loader.getConfigPath()).toBeNull(); // 从字符串加载时没有路径
    });
  });

  describe('createDefaultConfig', () => {
    it('should create default config', () => {
      const loader = new SchemaConfigLoader();
      const config = loader.createDefaultConfig();

      expect(config.version).toBe('1.0.0');
      expect(config.standardFields).toEqual([]);
    });
  });
});

describe('SchemaConfigValidator', () => {
  describe('validate', () => {
    it('should pass for valid config', () => {
      const config: FieldSchemaConfig = {
        version: '1.0.0',
        standardFields: [
          {
            fieldCode: 'PATIENT_ID',
            fieldName: '患者ID',
            description: '患者唯一标识',
            dataType: 'string',
            codingSystem: 'intra',
            required: true,
          },
        ],
        systems: [
          {
            systemId: 'HIS',
            systemName: '医院信息系统',
            systemType: 'his',
            fields: [
              {
                fieldName: 'patient_id',
                standardFieldCode: 'PATIENT_ID',
              },
            ],
          },
        ],
      };

      const validator = new SchemaConfigValidator(config);
      const result = validator.validate();

      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
      expect(result.stats.totalFields).toBe(1);
      expect(result.stats.totalSystems).toBe(1);
    });

    it('should detect duplicate field codes', () => {
      const config: FieldSchemaConfig = {
        version: '1.0.0',
        standardFields: [
          {
            fieldCode: 'PATIENT_ID',
            fieldName: '患者ID',
            description: '患者唯一标识',
            dataType: 'string',
            codingSystem: 'intra',
          },
          {
            fieldCode: 'PATIENT_ID', // 重复
            fieldName: '患者ID2',
            description: '另一个患者ID',
            dataType: 'string',
            codingSystem: 'intra',
          },
        ],
        systems: [],
      };

      const validator = new SchemaConfigValidator(config);
      const result = validator.validate();

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.type === 'duplicate_field')).toBe(true);
    });

    it('should detect duplicate system ids', () => {
      const config: FieldSchemaConfig = {
        version: '1.0.0',
        standardFields: [],
        systems: [
          {
            systemId: 'HIS',
            systemName: '医院信息系统',
            systemType: 'his',
            fields: [],
          },
          {
            systemId: 'HIS', // 重复
            systemName: '另一个HIS',
            systemType: 'his',
            fields: [],
          },
        ],
      };

      const validator = new SchemaConfigValidator(config);
      const result = validator.validate();

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.type === 'duplicate_system')).toBe(true);
    });

    it('should detect invalid coding system', () => {
      const config: FieldSchemaConfig = {
        version: '1.0.0',
        standardFields: [
          {
            fieldCode: 'TEST',
            fieldName: '测试字段',
            description: '测试',
            dataType: 'string',
            codingSystem: 'invalid_system' as any,
          },
        ],
        systems: [],
      };

      const validator = new SchemaConfigValidator(config);
      const result = validator.validate();

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.type === 'invalid_coding_system')).toBe(true);
    });

    it('should detect invalid data type', () => {
      const config: FieldSchemaConfig = {
        version: '1.0.0',
        standardFields: [
          {
            fieldCode: 'TEST',
            fieldName: '测试字段',
            description: '测试',
            dataType: 'invalid_type' as any,
            codingSystem: 'intra',
          },
        ],
        systems: [],
      };

      const validator = new SchemaConfigValidator(config);
      const result = validator.validate();

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.type === 'invalid_data_type')).toBe(true);
    });

    it('should detect invalid field references', () => {
      const config: FieldSchemaConfig = {
        version: '1.0.0',
        standardFields: [
          {
            fieldCode: 'PATIENT_ID',
            fieldName: '患者ID',
            description: '测试',
            dataType: 'string',
            codingSystem: 'intra',
          },
        ],
        systems: [
          {
            systemId: 'LIS',
            systemName: 'LIS系统',
            systemType: 'lis',
            fields: [
              {
                fieldName: 'patient_id',
                standardFieldCode: 'NONEXISTENT_FIELD', // 不存在的引用
              },
            ],
          },
        ],
      };

      const validator = new SchemaConfigValidator(config);
      const result = validator.validate();

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.type === 'invalid_field_ref')).toBe(true);
    });

    it('should detect missing required fields', () => {
      const config: FieldSchemaConfig = {
        version: '1.0.0',
        standardFields: [
          {
            fieldCode: '', // 空字段代码
            fieldName: '测试字段',
            description: '测试',
            dataType: 'string',
            codingSystem: 'intra',
          },
        ],
        systems: [],
      };

      const validator = new SchemaConfigValidator(config);
      const result = validator.validate();

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.type === 'missing_required')).toBe(true);
    });
  });

  describe('validateSchemaConfig helper', () => {
    it('should return validation result using helper function', () => {
      const config = createEmptyConfig();
      const result = validateSchemaConfig(config);

      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });
  });
});

describe('Config Integration', () => {
  it('should load and validate a complete config', async () => {
    const loader = new SchemaConfigLoader();
    const config: FieldSchemaConfig = {
      version: '1.0.0',
      description: '完整配置测试',
      standardFields: [
        {
          fieldCode: 'PATIENT_ID',
          fieldName: '患者ID',
          description: '患者唯一标识',
          dataType: 'string',
          codingSystem: 'intra',
          required: true,
        },
        {
          fieldCode: 'ORDER_ID',
          fieldName: '申请单号',
          description: '检验申请单号',
          dataType: 'string',
          codingSystem: 'intra',
          required: true,
        },
      ],
      systems: [
        {
          systemId: 'HIS',
          systemName: '医院信息系统',
          systemType: 'his',
          fields: [
            {
              fieldName: 'patient_id',
              standardFieldCode: 'PATIENT_ID',
            },
            {
              fieldName: 'order_no',
              standardFieldCode: 'ORDER_ID',
            },
          ],
        },
        {
          systemId: 'LIS',
          systemName: '检验信息系统',
          systemType: 'lis',
          fields: [
            {
              fieldName: 'PID',
              standardFieldCode: 'PATIENT_ID',
            },
            {
              fieldName: 'ORDER_NO',
              standardFieldCode: 'ORDER_ID',
            },
          ],
        },
      ],
    };

    // 加载配置
    await loader.loadFromString(JSON.stringify(config), 'json');
    const loadedConfig = loader.getConfig();

    // 验证配置
    const validator = new SchemaConfigValidator(loadedConfig!);
    const result = validator.validate();

    expect(result.valid).toBe(true);
    expect(result.stats.totalFields).toBe(2);
    expect(result.stats.totalSystems).toBe(2);
  });
});
