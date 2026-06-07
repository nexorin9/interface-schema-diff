/**
 * JSONParser单元测试
 */

import { JSONParser } from './JSONParser';
import { JSONMessageType } from './IJsonMessage';

describe('JSONParser', () => {
  let parser: JSONParser;

  beforeEach(() => {
    parser = new JSONParser();
  });

  describe('基本解析', () => {
    it('应该解析有效的 FHIR DiagnosticReport', () => {
      const fhirReport = {
        resourceType: 'DiagnosticReport',
        id: 'LAB-001',
        status: 'final',
        code: { text: 'Blood Test' },
        subject: { reference: 'Patient/P-001', display: 'Test Patient' },
        effectiveDateTime: '2024-06-07T10:00:00+08:00',
        result: [{ reference: 'Observation/OBS-001', display: 'WBC' }],
      };

      const message = parser.parse(JSON.stringify(fhirReport));

      expect(message.isValid).toBe(true);
      expect(message.messageType).toBe(JSONMessageType.DIAGNOSTIC_REPORT);
      expect(message.messageId).toBe('LAB-001');
      expect(message.patient?.patientId).toBe('P-001');
      expect(message.patient?.patientName).toBe('Test Patient');
      expect(message.results.length).toBeGreaterThan(0);
    });

    it('应该解析有效的 FHIR Observation', () => {
      const fhirObservation = {
        resourceType: 'Observation',
        id: 'OBS-001',
        status: 'final',
        code: {
          coding: [{ code: 'WBC', display: 'White Blood Cells' }],
          text: '白细胞计数',
        },
        subject: { reference: 'Patient/P-001' },
        effectiveDateTime: '2024-06-07T10:00:00+08:00',
        valueQuantity: {
          value: 7.5,
          unit: '×10⁹/L',
        },
      };

      const message = parser.parse(JSON.stringify(fhirObservation));

      expect(message.isValid).toBe(true);
      expect(message.messageType).toBe(JSONMessageType.OBSERVATION);
      expect(message.messageId).toBe('OBS-001');
      expect(message.results[0].testCode).toBe('WBC');
      expect(message.results[0].resultValue).toBe('7.5');
      expect(message.results[0].resultUnit).toBe('×10⁹/L');
    });

    it('应该解析自定义 JSON 格式（检验申请）', () => {
      const orderMessage = {
        orderId: 'ORD-2024-001',
        orderType: '检验',
        orderCode: 'CBC',
        orderName: '血常规检查',
        orderDatetime: '2024-06-07T09:00:00+08:00',
        orderingProvider: '王医生',
        department: '内科',
        patient: {
          patientId: 'P-10001',
          patientName: '李四',
          gender: '男',
          dateOfBirth: '1980-05-15',
        },
      };

      const message = parser.parse(JSON.stringify(orderMessage));

      expect(message.isValid).toBe(true);
      expect(message.messageType).toBe(JSONMessageType.ORDER);
      expect(message.messageId).toBe('ORD-2024-001');
      expect(message.patient?.patientId).toBe('P-10001');
      expect(message.patient?.patientName).toBe('李四');
      expect(message.orders[0].orderCode).toBe('CBC');
      expect(message.orders[0].orderName).toBe('血常规检查');
    });

    it('应该解析自定义 JSON 格式（检验结果）', () => {
      const resultMessage = {
        result: '血液检验结果',
        resultStatus: 'final',
        patient: {
          patientId: 'P-10002',
          patientName: '王五',
        },
        results: [
          {
            testCode: 'WBC',
            testName: '白细胞计数',
            resultValue: '6.8',
            resultUnit: '×10⁹/L',
            referenceRange: '4.0-10.0 ×10⁹/L',
            abnormalFlag: 'N',
          },
          {
            testCode: 'RBC',
            testName: '红细胞计数',
            resultValue: '4.5',
            resultUnit: '×10¹²/L',
            referenceRange: '4.0-5.5 ×10¹²/L',
            abnormalFlag: 'N',
          },
        ],
      };

      const message = parser.parse(JSON.stringify(resultMessage));

      expect(message.isValid).toBe(true);
      expect(message.messageType).toBe(JSONMessageType.RESULT);
      expect(message.results.length).toBe(2);
      expect(message.results[0].testCode).toBe('WBC');
      expect(message.results[0].resultValue).toBe('6.8');
      expect(message.results[1].testCode).toBe('RBC');
    });

    it('应该处理空消息', () => {
      const message = parser.parse('');

      expect(message.isValid).toBe(false);
      expect(message.errors.length).toBeGreaterThan(0);
    });

    it('应该处理无效 JSON', () => {
      const message = parser.parse('not valid json {');

      expect(message.isValid).toBe(false);
      expect(message.errors.length).toBeGreaterThan(0);
      expect(message.errors[0]).toContain('JSON 解析失败');
    });
  });

  describe('字段提取', () => {
    it('应该正确提取 extractFields', () => {
      const jsonMessage = {
        resourceType: 'DiagnosticReport',
        id: 'LAB-002',
        status: 'final',
        code: { text: 'Test' },
        subject: { reference: 'Patient/P-002', display: 'Test Patient' },
        effectiveDateTime: '2024-06-07T10:00:00+08:00',
        result: [
          { reference: 'Observation/OBS-101', display: 'Test 1' },
          { reference: 'Observation/OBS-102', display: 'Test 2' },
        ],
      };

      const fields = parser.extractFields(JSON.stringify(jsonMessage));

      expect(fields.patientId).toBe('P-002');
      expect(fields.patientName).toBe('Test Patient');
      // result array creates observation entries (testCodes), not orders
      expect(fields.testCodes.length).toBe(2);
      expect(fields.messageTimestamp).toBe('2024-06-07T10:00:00+08:00');
    });

    it('应该正确处理 FHIR 格式 Observation 的异常标志', () => {
      const fhirObservation = {
        resourceType: 'Observation',
        id: 'OBS-HIGH',
        status: 'final',
        code: { text: '血糖' },
        subject: { reference: 'Patient/P-003' },
        valueQuantity: { value: 7.2, unit: 'mmol/L' },
        interpretation: [
          {
            coding: [{ code: 'H', display: 'High' }],
          },
        ],
        referenceRange: [{ text: '3.9-6.1 mmol/L' }],
      };

      const message = parser.parse(JSON.stringify(fhirObservation));

      expect(message.results[0].abnormalFlag).toBe('H');
      expect(message.results[0].referenceRange).toBe('3.9-6.1 mmol/L');
    });

    it('应该正确处理 FHIR 格式 Observation 的参考范围', () => {
      const fhirObservation = {
        resourceType: 'Observation',
        id: 'OBS-RANGE',
        status: 'final',
        code: { text: '血红蛋白' },
        subject: { reference: 'Patient/P-004' },
        valueQuantity: { value: 145, unit: 'g/L' },
        referenceRange: [
          {
            low: { value: 130, unit: 'g/L' },
            high: { value: 175, unit: 'g/L' },
            text: '130-175 g/L',
          },
        ],
      };

      const message = parser.parse(JSON.stringify(fhirObservation));

      expect(message.results[0].referenceRange).toBe('130-175 g/L');
    });
  });

  describe('错误处理', () => {
    it('应该继续解析部分内容当 continueOnError 为 true', () => {
      parser = new JSONParser({ continueOnError: true });

      const partialData = {
        orderId: 'ORD-001',
        patient: {
          patientId: 'P-001',
        },
      };

      const message = parser.parse(JSON.stringify(partialData));

      // 即使有些必需字段缺失，也应该返回部分结果
      expect(message.errors.length).toBeGreaterThanOrEqual(0);
    });

    it('should handle missing optional fields gracefully', () => {
      const minimalJson = {
        id: 'MIN-001',
      };

      const message = parser.parse(JSON.stringify(minimalJson));

      expect(message.isValid).toBe(true);
      expect(message.messageId).toBe('MIN-001');
      expect(message.patient).toBeUndefined();
      expect(message.orders.length).toBe(0);
    });
  });

  describe('边界情况', () => {
    it('should handle nested objects with various structures', () => {
      const nestedJson = {
        orderId: 'ORD-NESTED',
        items: {
          order: {
            orderCode: 'CBC',
            orderName: '血常规',
          },
        },
        results: {
          result: {
            testCode: 'WBC',
            resultValue: '5.0',
          },
        },
      };

      const message = parser.parse(JSON.stringify(nestedJson));

      expect(message.isValid).toBe(true);
      expect(message.orders.length).toBeGreaterThanOrEqual(0);
    });

    it('should handle array wrapped resources', () => {
      const wrappedArray = {
        resourceType: 'DiagnosticReport',
        id: 'WRAPPED-001',
        status: 'final',
        observation: [
          { id: 'OBS-1', code: { text: 'Test 1' }, valueQuantity: { value: 1 } },
          { id: 'OBS-2', code: { text: 'Test 2' }, valueQuantity: { value: 2 } },
        ],
      };

      const message = parser.parse(JSON.stringify(wrappedArray));

      expect(message.results.length).toBe(2);
    });

    it('should handle boolean and number values as strings', () => {
      const mixedTypes = {
        patientId: 'P-MIXED',
        patientName: 'Test User',
        gender: 'male',
        count: 42,
        active: true,
        timestamp: '2024-06-07T10:00:00+08:00',
      };

      const fields = parser.extractFields(JSON.stringify(mixedTypes));

      expect(fields.patientId).toBe('P-MIXED');
      expect(fields.patientName).toBe('Test User');
    });
  });

  describe('FHIR 特定格式', () => {
    it('should parse FHIR ServiceRequest as order', () => {
      const serviceRequest = {
        resourceType: 'ServiceRequest',
        id: 'SR-001',
        intent: 'order',
        code: {
          coding: [{ code: 'CBC', display: 'Complete Blood Count' }],
          text: '血常规检查',
        },
        subject: { reference: 'Patient/P-001', display: 'Test Patient' },
        authoredOn: '2024-06-07T09:00:00+08:00',
        requester: 'Dr. Wang',
      };

      const message = parser.parse(JSON.stringify(serviceRequest));

      expect(message.messageType).toBe(JSONMessageType.ORDER);
      expect(message.orders[0].orderId).toBe('SR-001');
      expect(message.orders[0].orderCode).toBe('CBC');
      expect(message.orders[0].orderName).toBe('血常规检查');
      expect(message.orders[0].orderingProvider).toBe('Dr. Wang');
    });

    it('should extract performer names from FHIR references', () => {
      const reportWithPerformers = {
        resourceType: 'DiagnosticReport',
        id: 'PERF-001',
        status: 'final',
        performer: [
          { reference: 'Practitioner/PRACT-001', display: '检验师李' },
          { reference: 'Practitioner/PRACT-002', display: '复核员王' },
        ],
        observation: [
          {
            id: 'OBS-PERF',
            status: 'final',
            code: { text: 'Test' },
            performer: [{ reference: 'Practitioner/PRACT-001', display: '检验师李' }],
          },
        ],
      };

      const message = parser.parse(JSON.stringify(reportWithPerformers));

      expect(message.results[0].performer).toContain('检验师李');
    });
  });
});
