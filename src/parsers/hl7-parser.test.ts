/**
 * HL7Parser 单元测试
 */

import { HL7Parser, createHL7Parser } from './HL7Parser';
import { HL7Message } from './IHL7Message';

describe('HL7Parser', () => {
  let parser: HL7Parser;

  beforeEach(() => {
    parser = new HL7Parser();
  });

  describe('parse', () => {
    it('应正确解析标准 HL7 ORM^O01 消息', () => {
      const hl7Message = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5
PID|||P123456^^^HOSPITAL_A||张三^ZHANG^SAN||19800515|M|||北京市朝阳区建国路123号||13800138000
ORC|RE|ORD001^HOSPITAL_A|ORD002^HOSPITAL_B|CBC^血常规^LAB|||SC||20260607100000|||||||||||||||F
OBR|1|ORD001^HOSPITAL_A|ORD002^HOSPITAL_B|CBC^血常规^LAB|||20260607100000|||||||||||||||F
OBX|1|NM|WBC^白细胞计数^LAB||6.5|10^9/L|4.0-10.0|N|||F|||20260607110000
OBX|2|NM|RBC^红细胞计数^LAB||4.8|10^12/L|4.0-5.5|N|||F|||20260607110000`;

      const result = parser.parse(hl7Message);

      expect(result.isValid).toBe(true);
      expect(result.messageType).toBe('ORM^O01');
      expect(result.msh?.sendingApplication).toBe('HIS');
      expect(result.msh?.sendingFacility).toBe('HOSPITAL_A');
      expect(result.msh?.receivingApplication).toBe('LIS');
      expect(result.msh?.receivingFacility).toBe('HOSPITAL_B');
      expect(result.msh?.messageControlId).toBe('MSG001');
      expect(result.msh?.timestamp).toBe('20260607120000');
    });

    it('应正确解析 MSH 段字段', () => {
      const hl7Message = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5`;

      const result = parser.parse(hl7Message);

      expect(result.msh?.encodingCharacters).toBe('^~\\&');
      expect(result.msh?.sendingApplication).toBe('HIS');
      expect(result.msh?.sendingFacility).toBe('HOSPITAL_A');
      expect(result.msh?.receivingApplication).toBe('LIS');
      expect(result.msh?.receivingFacility).toBe('HOSPITAL_B');
    });

    it('应正确解析 PID 段患者信息', () => {
      const hl7Message = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5
PID|||P123456^^^HOSPITAL_A||张三^ZHANG^SAN||19800515|M|||北京市朝阳区建国路123号||13800138000`;

      const result = parser.parse(hl7Message);

      expect(result.pid?.patientId).toBe('P123456');
      expect(result.pid?.patientName).toBe('张三');
      expect(result.pid?.dateOfBirth).toBe('19800515');
      expect(result.pid?.gender).toBe('M');
    });

    it('应正确解析 OBR 段（检验医嘱）', () => {
      const hl7Message = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5
OBR|1|ORD001^HOSPITAL_A|ORD002^HOSPITAL_B|CBC^血常规^LAB|||20260607100000|||||||||||||||F`;

      const result = parser.parse(hl7Message);

      expect(result.obrList.length).toBe(1);
      expect(result.obrList[0].placerOrderNumber).toBe('ORD001');
      expect(result.obrList[0].fillerOrderNumber).toBe('ORD002');
      expect(result.obrList[0].universalServiceId).toBe('ORD002');
    });

    it('应正确解析 OBX 段（检验结果）', () => {
      const hl7Message = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5
OBX|1|NM|WBC^白细胞计数^LAB||6.5|10^9/L|4.0-10.0|N|||F|||20260607110000
OBX|2|NM|RBC^红细胞计数^LAB||4.8|10^12/L|4.0-5.5|N|||F|||20260607110000`;

      const result = parser.parse(hl7Message);

      expect(result.obxList.length).toBe(2);
      expect(result.obxList[0].setId).toBe('1');
      expect(result.obxList[0].valueType).toBe('NM');
      expect(result.obxList[0].observationIdentifier).toBe('WBC');
      expect(result.obxList[0].observationValue).toBe('6.5');
      expect(result.obxList[0].units).toBe('10^9/L');
      expect(result.obxList[0].referenceRange).toBe('4.0-10.0');
      expect(result.obxList[0].abnormalFlags).toBe('N');

      expect(result.obxList[1].observationIdentifier).toBe('RBC');
      expect(result.obxList[1].observationValue).toBe('4.8');
    });

    it('应正确解析 NK1 段（联系人信息）', () => {
      const hl7Message = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5
NK1|1|李四^LI^SI|配偶|北京市朝阳区建国路456号||13900139000`;

      const result = parser.parse(hl7Message);

      expect(result.nk1List.length).toBe(1);
      expect(result.nk1List[0].name).toBe('李四');
      expect(result.nk1List[0].relationship).toBe('配偶');
    });

    it('应处理空消息', () => {
      const result = parser.parse('');

      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('应在首段不是 MSH 时报错', () => {
      const result = parser.parse('PID|||123');

      expect(result.isValid).toBe(false);
      expect(result.errors[0]).toContain('MSH');
    });

    it('应存储原始段数据', () => {
      const hl7Message = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5
PID|||P123456
OBX|1|NM|WBC||6.5`;

      const result = parser.parse(hl7Message);

      expect(result.rawSegments.has('MSH')).toBe(true);
      expect(result.rawSegments.has('PID')).toBe(true);
      expect(result.rawSegments.has('OBX')).toBe(true);
    });

    it('应处理 \n 换行符', () => {
      const hl7Message = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5
PID|||P123456`;

      const result = parser.parse(hl7Message.replace('\r', '\n'));

      expect(result.isValid).toBe(true);
    });
  });

  describe('extractFields', () => {
    it('应提取关键字段', () => {
      const hl7Message = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5
PID|||P123456||张三
OBR|1|ORD001||CBC^血常规^LAB
OBX|1|NM|WBC||6.5|10^9/L|4.0-10.0|H`;

      const fields = parser.extractFields(hl7Message);

      expect(fields.sendingApplication).toBe('HIS');
      expect(fields.sendingFacility).toBe('HOSPITAL_A');
      expect(fields.patientId).toBe('P123456');
      expect(fields.patientName).toBe('张三');
      expect(fields.placerOrderNumbers).toContain('ORD001');
      expect(fields.observationIdentifiers).toContain('WBC');
      expect(fields.observationValues).toContain('6.5');
      expect(fields.abnormalFlags).toContain('H');
    });

    it('应处理缺失字段', () => {
      const hl7Message = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5`;

      const fields = parser.extractFields(hl7Message);

      expect(fields.sendingApplication).toBe('HIS');
      expect(fields.patientId).toBe('');
      expect(fields.placerOrderNumbers.length).toBe(0);
    });
  });

  describe('createHL7Parser', () => {
    it('应创建默认解析器', () => {
      const parser = createHL7Parser();
      expect(parser).toBeInstanceOf(HL7Parser);
    });

    it('应接受自定义选项', () => {
      const parser = createHL7Parser({ continueOnError: false });
      expect(parser).toBeInstanceOf(HL7Parser);
    });
  });

  describe('错误处理', () => {
    it('应在 continueOnError 模式下收集警告', () => {
      const parser = new HL7Parser({ continueOnError: true });
      const hl7Message = `MSH|^~\\&|HIS|HOSPITAL_A|LIS|HOSPITAL_B|20260607120000||ORM^O01|MSG001|P|2.5
UNKNOWN|invalid`;

      const result = parser.parse(hl7Message);

      expect(result.warnings.length).toBeGreaterThan(0);
    });

    it('应在 continueOnError: false 时停止解析', () => {
      const parser = new HL7Parser({ continueOnError: false });
      // 使用不以MSH开头的无效报文触发解析失败
      const hl7Message = `INVALID|||20260607120000||ORM^O01|MSG001|P|2.5`;

      const result = parser.parse(hl7Message);

      expect(result.isValid).toBe(false);
    });
  });
});
