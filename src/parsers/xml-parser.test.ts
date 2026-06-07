/**
 * XMLParser 单元测试
 */

import { XMLParser } from './XMLParser';
import { XMLMessageType } from './IXmlMessage';

describe('XMLParser', () => {
  let parser: XMLParser;

  beforeEach(() => {
    parser = new XMLParser();
  });

  describe('parse - 基础解析', () => {
    it('应该正确解析有效的检验申请 XML', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<LisOrderMessage>
  <MessageID>ORD2025060700001</MessageID>
  <MessageTime>2025-06-07T10:30:00</MessageTime>
  <Patient>
    <PatientID>P12345678</PatientID>
    <PatientName>张三</PatientName>
    <Gender>男</Gender>
    <DateOfBirth>1985-03-15</DateOfBirth>
    <PhoneNumber>13800138000</PhoneNumber>
    <Address>北京市朝阳区某街道某号</Address>
  </Patient>
  <Orders>
    <Order>
      <OrderID>ORD2025060700001</OrderID>
      <OrderType>检验</OrderType>
      <OrderCode>LIS001</OrderCode>
      <OrderName>血常规检查</OrderName>
      <OrderDatetime>2025-06-07T09:00:00</OrderDatetime>
      <OrderingProvider>李医生</OrderingProvider>
      <Department>内科</Department>
      <SpecimenType>全血</SpecimenType>
      <Priority>常规</Priority>
    </Order>
  </Orders>
</LisOrderMessage>`;

      const result = await parser.parse(xml);

      expect(result.isValid).toBe(true);
      expect(result.messageType).toBe(XMLMessageType.ORDER);
      expect(result.messageId).toBe('ORD2025060700001');
      expect(result.timestamp).toBe('2025-06-07T10:30:00');
      expect(result.patient).toBeDefined();
      expect(result.patient?.patientId).toBe('P12345678');
      expect(result.patient?.patientName).toBe('张三');
      expect(result.orders).toHaveLength(1);
      expect(result.orders[0].orderId).toBe('ORD2025060700001');
      expect(result.orders[0].orderCode).toBe('LIS001');
      expect(result.orders[0].orderName).toBe('血常规检查');
    });

    it('应该正确解析检验结果 XML', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<LisResultMessage>
  <MessageID>RES2025060700001</MessageID>
  <MessageTime>2025-06-07T11:00:00</MessageTime>
  <Patient>
    <PatientID>P12345678</PatientID>
    <PatientName>张三</PatientName>
  </Patient>
  <Order>
    <OrderID>ORD2025060700001</OrderID>
  </Order>
  <Results>
    <Result>
      <TestCode>WBC</TestCode>
      <TestName>白细胞计数</TestName>
      <ResultValue>6.5</ResultValue>
      <ResultUnit>10^9/L</ResultUnit>
      <ReferenceRange>4.0-10.0</ReferenceRange>
      <AbnormalFlag>N</AbnormalFlag>
      <ResultDatetime>2025-06-07T10:45:00</ResultDatetime>
      <ResultStatus>F</ResultStatus>
      <Performer>检验师王</Performer>
    </Result>
  </Results>
</LisResultMessage>`;

      const result = await parser.parse(xml);

      expect(result.isValid).toBe(true);
      expect(result.messageType).toBe(XMLMessageType.RESULT);
      expect(result.messageId).toBe('RES2025060700001');
      expect(result.patient?.patientId).toBe('P12345678');
      expect(result.results).toHaveLength(1);
      expect(result.results[0].testCode).toBe('WBC');
      expect(result.results[0].resultValue).toBe('6.5');
      expect(result.results[0].abnormalFlag).toBe('N');
    });

    it('应该处理空消息', async () => {
      const result = await parser.parse('');

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('消息为空或格式无效');
    });

    it('应该处理无效 XML', async () => {
      const result = await parser.parse('not valid xml <<>>');

      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('parse - 多记录处理', () => {
    it('应该正确解析包含多个医嘱的 XML', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<LisOrderMessage>
  <MessageID>ORD2025060700001</MessageID>
  <Orders>
    <Order>
      <OrderID>ORD001</OrderID>
      <OrderCode>LIS001</OrderCode>
    </Order>
    <Order>
      <OrderID>ORD002</OrderID>
      <OrderCode>LIS002</OrderCode>
    </Order>
  </Orders>
</LisOrderMessage>`;

      const result = await parser.parse(xml);

      expect(result.isValid).toBe(true);
      expect(result.orders).toHaveLength(2);
      expect(result.orders[0].orderId).toBe('ORD001');
      expect(result.orders[1].orderId).toBe('ORD002');
    });

    it('应该正确解析包含多个结果的 XML', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<LisResultMessage>
  <MessageID>RES001</MessageID>
  <Results>
    <Result>
      <TestCode>WBC</TestCode>
      <ResultValue>6.5</ResultValue>
    </Result>
    <Result>
      <TestCode>RBC</TestCode>
      <ResultValue>4.8</ResultValue>
    </Result>
    <Result>
      <TestCode>PLT</TestCode>
      <ResultValue>200</ResultValue>
    </Result>
  </Results>
</LisResultMessage>`;

      const result = await parser.parse(xml);

      expect(result.isValid).toBe(true);
      expect(result.results).toHaveLength(3);
    });
  });

  describe('extractFields', () => {
    it('应该正确提取关键字段', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<LisOrderMessage>
  <MessageID>ORD001</MessageID>
  <MessageTime>2025-06-07T10:00:00</MessageTime>
  <Patient>
    <PatientID>P001</PatientID>
    <PatientName>测试患者</PatientName>
  </Patient>
  <Orders>
    <Order>
      <OrderID>ORD001</OrderID>
      <OrderCode>LIS001</OrderCode>
    </Order>
  </Orders>
</LisOrderMessage>`;

      const fields = await parser.extractFields(xml);

      expect(fields.patientId).toBe('P001');
      expect(fields.patientName).toBe('测试患者');
      expect(fields.orderIds).toContain('ORD001');
      expect(fields.messageTimestamp).toBe('2025-06-07T10:00:00');
    });
  });

  describe('parseSync', () => {
    it('应该正确执行同步解析', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<LisOrderMessage>
  <MessageID>ORD001</MessageID>
  <Patient>
    <PatientID>P001</PatientID>
  </Patient>
  <Orders>
    <Order>
      <OrderID>ORD001</OrderID>
    </Order>
  </Orders>
</LisOrderMessage>`;

      const result = parser.parseSync(xml);

      expect(result.isValid).toBe(true);
      expect(result.messageId).toBe('ORD001');
      expect(result.orders).toHaveLength(1);
    });
  });

  describe('消息类型自动检测', () => {
    it('应该正确检测 ORDER 类型', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<OrderRequest>
  <MessageID>ORD001</MessageID>
</OrderRequest>`;

      const result = await parser.parse(xml);
      expect(result.messageType).toBe(XMLMessageType.ORDER);
    });

    it('应该正确检测 RESULT 类型', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ResultReport>
  <MessageID>RES001</MessageID>
</ResultReport>`;

      const result = await parser.parse(xml);
      expect(result.messageType).toBe(XMLMessageType.RESULT);
    });

    it('应该正确检测 PATIENT 类型', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<PatientInfo>
  <MessageID>PAT001</MessageID>
</PatientInfo>`;

      const result = await parser.parse(xml);
      expect(result.messageType).toBe(XMLMessageType.PATIENT);
    });
  });

  describe('错误处理', () => {
    it('应该在 continueOnError=false 时标记为无效', async () => {
      const parserNoContinue = new XMLParser({ continueOnError: false });
      const result = await parserNoContinue.parse('invalid xml');

      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });
});
