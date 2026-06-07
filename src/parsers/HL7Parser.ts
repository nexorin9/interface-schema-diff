/**
 * HL7 v2.x 报文解析器
 * 支持解析 MSH、OBR、OBX、NK1 等常见段
 */

import {
  HL7Message,
  MSHSegment,
  PIDSegment,
  OBRSegment,
  OBXSegment,
  NK1Segment,
  HL7ExtractedFields,
  HL7ParserOptions,
  HL7SegmentType,
} from './IHL7Message';

/** 默认 HL7 分隔符 */
const DEFAULT_ENCODING_CHARACTERS = '^~\\&';

/** 段分隔符 */
const SEGMENT_DELIMITER = '\r';

/** 字段分隔符 */
const FIELD_DELIMITER = '|';

/** 组件分隔符 */
const COMPONENT_DELIMITER = '^';

/** 重复分隔符 */
const REPETITION_DELIMITER = '~';

/** 子组件分隔符 */
const SUBCOMPONENT_DELIMITER = '&';

/**
 * HL7 v2.x 报文解析器
 */
export class HL7Parser {
  private options: Required<HL7ParserOptions>;

  constructor(options: HL7ParserOptions = {}) {
    this.options = {
      continueOnError: options.continueOnError ?? true,
      validateMSH: options.validateMSH ?? true,
      encodingCharacters: options.encodingCharacters ?? DEFAULT_ENCODING_CHARACTERS,
    };
  }

  /**
   * 解析 HL7 报文
   * @param rawMessage 原始 HL7 报文字符串
   * @returns 解析后的 HL7Message 对象
   */
  parse(rawMessage: string): HL7Message {
    const message: HL7Message = {
      rawMessage,
      messageType: '',
      messageControlId: '',
      timestamp: '',
      msh: undefined,
      pid: undefined,
      obrList: [],
      obxList: [],
      nk1List: [],
      rawSegments: new Map(),
      warnings: [],
      isValid: true,
      errors: [],
    };

    // 清理报文（统一换行符）
    const cleanedMessage = rawMessage.replace(/\n/g, '\r').replace(/\r\r/g, '\r');
    const segments = cleanedMessage.split(SEGMENT_DELIMITER).filter(s => s.trim().length > 0);

    if (segments.length === 0) {
      message.errors.push('消息为空或格式无效');
      message.isValid = false;
      return message;
    }

    // 解析 MSH 段（必须为首段）
    if (!segments[0].startsWith('MSH')) {
      message.errors.push('消息首段必须是 MSH');
      message.isValid = false;
      return message;
    }

    try {
      message.msh = this.parseMSH(segments[0]);
      message.messageType = message.msh.messageType;
      message.messageControlId = message.msh.messageControlId;
      message.timestamp = message.msh.timestamp;
      // 存储 MSH 段原始数据
      message.rawSegments.set('MSH', [segments[0]]);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      message.errors.push(`MSH 段解析失败: ${errorMsg}`);
      if (!this.options.continueOnError) {
        message.isValid = false;
        return message;
      }
    }

    // 解析后续段
    for (let i = 1; i < segments.length; i++) {
      const segment = segments[i];
      const segmentType = this.getSegmentType(segment);

      if (!segmentType) {
        message.warnings.push(`无法识别的段类型: ${segment.substring(0, 20)}...`);
        continue;
      }

      // 存储原始段
      const segmentKey = String(segmentType);
      if (!message.rawSegments.has(segmentKey)) {
        message.rawSegments.set(segmentKey, []);
      }
      message.rawSegments.get(segmentKey)!.push(segment);

      try {
        switch (segmentType) {
          case HL7SegmentType.PID:
            message.pid = this.parsePID(segment);
            break;
          case HL7SegmentType.OBR:
            message.obrList.push(this.parseOBR(segment));
            break;
          case HL7SegmentType.OBX:
            message.obxList.push(this.parseOBX(segment));
            break;
          case HL7SegmentType.NK1:
            message.nk1List.push(this.parseNK1(segment));
            break;
          default:
            // 其他段仅记录原始数据
            break;
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        message.warnings.push(`${segmentType} 段解析警告: ${errorMsg}`);
      }
    }

    return message;
  }

  /**
   * 从报文提取关键字段（标准化输出）
   * @param rawMessage 原始 HL7 报文
   * @returns 提取的关键字段
   */
  extractFields(rawMessage: string): HL7ExtractedFields {
    const message = this.parse(rawMessage);
    return this.messageToExtractedFields(message);
  }

  /**
   * 将解析后的消息转换为标准字段格式
   */
  private messageToExtractedFields(message: HL7Message): HL7ExtractedFields {
    const fields: HL7ExtractedFields = {
      sendingApplication: message.msh?.sendingApplication || '',
      sendingFacility: message.msh?.sendingFacility || '',
      receivingApplication: message.msh?.receivingApplication || '',
      receivingFacility: message.msh?.receivingFacility || '',
      patientId: message.pid?.patientId || '',
      patientName: message.pid?.patientName || '',
      placerOrderNumbers: message.obrList.map(obr => obr.placerOrderNumber).filter(s => s),
      observationIdentifiers: message.obxList.map(obx => obx.observationIdentifier).filter(s => s),
      observationValues: message.obxList.map(obx => obx.observationValue).filter(s => s),
      units: message.obxList.map(obx => obx.units).filter(s => s),
      referenceRanges: message.obxList.map(obx => obx.referenceRange).filter(s => s),
      abnormalFlags: message.obxList.map(obx => obx.abnormalFlags).filter(s => s),
      messageTimestamp: message.timestamp,
    };

    return fields;
  }

  /**
   * 解析 MSH 段
   */
  private parseMSH(segment: string): MSHSegment {
    const fields = segment.split(FIELD_DELIMITER);

    // MSH-1: 编码字符（位置0，但 MSH 段从1开始计数）
    // MSH-2: 字段分隔符（在标准 HL7 中是 |）
    // 实际上 MSH-1 的位置是 1，但数组索引从 0 开始，所以 fields[0] 是 "MSH"
    // fields[1] 才是编码字符，fields[2] 才是字段分隔符

    const encodingCharacters = fields.length > 1 ? fields[1] : DEFAULT_ENCODING_CHARACTERS;
    const fieldDelimiter = fields.length > 2 ? fields[2] : FIELD_DELIMITER;

    // 重新分割以正确处理 MSH 段
    // MSH|^~\&|...
    // 索引 0: MSH
    // 索引 1: 编码字符 (^~\&)
    // 索引 2: 字段分隔符 (|)
    // 索引 3: 发送应用 (MSH-3)
    // 索引 4: 发送机构 (MSH-4)
    // ...

    // 由于 MSH 段的字段分隔符是固定的 |（在 MSH-2 中定义），
    // 我们需要特殊处理 MSH 段

    const mshContent = segment.substring(3); // 去掉 "MSH"
    const mshDelimiter = mshContent[0]; // 编码字符后的第一个字符是字段分隔符
    const mshFields = mshContent.split(mshDelimiter);

    const msh: MSHSegment = {
      encodingCharacters: mshFields[0] || DEFAULT_ENCODING_CHARACTERS,
      sendingApplication: this.getFieldValue(mshFields, 2), // MSH-3
      sendingFacility: this.getFieldValue(mshFields, 3), // MSH-4
      receivingApplication: this.getFieldValue(mshFields, 4), // MSH-5
      receivingFacility: this.getFieldValue(mshFields, 5), // MSH-6
      messageType: this.getFieldValue(mshFields, 8), // MSH-9
      messageControlId: this.getFieldValue(mshFields, 9), // MSH-10
      processingId: this.getFieldValue(mshFields, 10), // MSH-11
      versionId: this.getFieldValue(mshFields, 11), // MSH-12
      timestamp: this.getFieldValue(mshFields, 6), // MSH-7
      security: this.getFieldValue(mshFields, 7), // MSH-8
      sequenceNum: this.getFieldValue(mshFields, 15), // MSH-16
    };

    // 验证 MSH
    if (this.options.validateMSH) {
      if (!msh.encodingCharacters) {
        throw new Error('MSH-1 编码字符不能为空');
      }
      if (!msh.messageType) {
        throw new Error('MSH-9 消息类型不能为空');
      }
    }

    return msh;
  }

  /**
   * 解析 PID 段
   */
  private parsePID(segment: string): PIDSegment {
    const fields = segment.split(FIELD_DELIMITER);

    return {
      patientId: this.getComponentValue(fields, 3, 0),
      patientIdentifierList: this.getRepeatValues(fields, 3),
      patientName: this.getComponentValue(fields, 5, 0),
      mothersMaidenName: this.getComponentValue(fields, 6, 0),
      dateOfBirth: this.getFieldValue(fields, 7),
      gender: this.getFieldValue(fields, 8),
      patientAlias: this.getFieldValue(fields, 9),
      race: this.getFieldValue(fields, 10),
      patientAddress: this.getComponentValue(fields, 11, 0),
      countryCode: this.getFieldValue(fields, 12),
      phoneNumberHome: this.getComponentValue(fields, 13, 0),
      phoneNumberBusiness: this.getComponentValue(fields, 14, 0),
      primaryLanguage: this.getFieldValue(fields, 15),
      maritalStatus: this.getFieldValue(fields, 16),
      religion: this.getFieldValue(fields, 17),
      patientAccountNumber: this.getComponentValue(fields, 18, 0),
    };
  }

  /**
   * 解析 OBR 段
   */
  private parseOBR(segment: string): OBRSegment {
    const fields = segment.split(FIELD_DELIMITER);

    return {
      placerOrderNumber: this.getComponentValue(fields, 2, 0), // OBR-3
      fillerOrderNumber: this.getComponentValue(fields, 3, 0), // OBR-4
      universalServiceId: this.getComponentValue(fields, 3, 0), // OBR-4 (same as filler order)
      priority: this.getFieldValue(fields, 4), // OBR-5
      requestedDatetime: this.getFieldValue(fields, 5), // OBR-6
      observationDateTime: this.getFieldValue(fields, 6), // OBR-7
      observationEndDateTime: this.getFieldValue(fields, 7), // OBR-8
      collectionVolume: this.getFieldValue(fields, 10), // OBR-11
      collectorIdentifier: this.getFieldValue(fields, 11), // OBR-12
      specimenActionCode: this.getFieldValue(fields, 14), // OBR-15
      dangerCode: this.getFieldValue(fields, 15), // OBR-16
      relevantClinicalInfo: this.getFieldValue(fields, 16), // OBR-17
      specimenReceivedDateTime: this.getFieldValue(fields, 21), // OBR-22
      orderingProvider: this.getComponentValue(fields, 15, 0), // OBR-16
      orderCallbackPhoneNumber: this.getComponentValue(fields, 16, 0), // OBR-17
      diagnosticServSectinId: this.getFieldValue(fields, 17), // OBR-18
      resultStatus: this.getFieldValue(fields, 24), // OBR-25
      parentResult: this.getFieldValue(fields, 25), // OBR-26
      transportationMode: this.getFieldValue(fields, 28), // OBR-29
      reasonForStudy: this.getFieldValue(fields, 30), // OBR-31
      resultReportStatusChg: this.getFieldValue(fields, 31), // OBR-32
      chargeToPractice: this.getFieldValue(fields, 32), // OBR-33
      diagnosisCode: this.getRepeatValues(fields, 33), // OBR-34
    };
  }

  /**
   * 解析 OBX 段
   */
  private parseOBX(segment: string): OBXSegment {
    const fields = segment.split(FIELD_DELIMITER);

    return {
      setId: this.getFieldValue(fields, 1), // OBX-1
      valueType: this.getFieldValue(fields, 2), // OBX-2
      observationIdentifier: this.getComponentValue(fields, 3, 0), // OBX-3
      observationSubId: this.getFieldValue(fields, 4), // OBX-4
      observationValue: this.getFieldValue(fields, 5), // OBX-5
      units: this.getFieldValue(fields, 6), // OBX-6
      referenceRange: this.getFieldValue(fields, 7), // OBX-7
      abnormalFlags: this.getFieldValue(fields, 8), // OBX-8
      probability: this.getFieldValue(fields, 9), // OBX-9
      natureOfAbnormalTest: this.getFieldValue(fields, 10), // OBX-10
      resultStatus: this.getFieldValue(fields, 11), // OBX-11
      observeResultLastValueChg: this.getFieldValue(fields, 12), // OBX-12
      userDefinedAccessChecks: this.getFieldValue(fields, 13), // OBX-13
      observationDateTime: this.getFieldValue(fields, 14), // OBX-14
      producersId: this.getFieldValue(fields, 15), // OBX-15
      responsibleObserver: this.getComponentValue(fields, 16, 0), // OBX-16
      observationMethod: this.getFieldValue(fields, 17), // OBX-17
      equipmentModel: this.getComponentValue(fields, 18, 0), // OBX-18
      dateTimeOfAnalysis: this.getFieldValue(fields, 19), // OBX-19
    };
  }

  /**
   * 解析 NK1 段
   */
  private parseNK1(segment: string): NK1Segment {
    const fields = segment.split(FIELD_DELIMITER);

    return {
      setId: this.getFieldValue(fields, 1), // NK1-1
      name: this.getComponentValue(fields, 2, 0), // NK1-2
      relationship: this.getComponentValue(fields, 3, 0), // NK1-3
      address: this.getComponentValue(fields, 4, 0), // NK1-4
      phoneNumber: this.getComponentValue(fields, 5, 0), // NK1-5
      contactRole: this.getFieldValue(fields, 7), // NK1-7
      startDate: this.getFieldValue(fields, 13), // NK1-13
      endDate: this.getFieldValue(fields, 14), // NK1-14
    };
  }

  /**
   * 获取段类型
   */
  private getSegmentType(segment: string): HL7SegmentType | null {
    if (segment.length < 3) {
      return null;
    }

    const type = segment.substring(0, 3).toUpperCase() as HL7SegmentType;

    switch (type) {
      case 'MSH':
      case 'PID':
      case 'OBR':
      case 'OBX':
      case 'NK1':
      case 'ORC':
      case 'AL1':
      case 'DG1':
      case 'PR1':
        return type as HL7SegmentType;
      default:
        // 检查 Z 段（自定义段）
        if (segment.length > 3 && segment.substring(0, 3).toUpperCase() === 'Z') {
          return 'Z段' as unknown as HL7SegmentType;
        }
        return null;
    }
  }

  /**
   * 安全获取字段值
   */
  private getFieldValue(fields: string[], index: number): string {
    if (index < 0 || index >= fields.length) {
      return '';
    }
    return fields[index] || '';
  }

  /**
   * 获取组件值（处理 ^ 分隔）
   */
  private getComponentValue(fields: string[], fieldIndex: number, componentIndex: number): string {
    const field = this.getFieldValue(fields, fieldIndex);
    if (!field) {
      return '';
    }

    const components = field.split(COMPONENT_DELIMITER);
    if (componentIndex < 0 || componentIndex >= components.length) {
      return '';
    }
    return components[componentIndex] || '';
  }

  /**
   * 获取重复字段值列表（处理 ~ 分隔）
   */
  private getRepeatValues(fields: string[], fieldIndex: number): string[] {
    const field = this.getFieldValue(fields, fieldIndex);
    if (!field) {
      return [];
    }

    return field.split(REPETITION_DELIMITER).filter(s => s);
  }

  /**
   * 获取子组件值（处理 & 分隔）
   */
  private getSubComponentValue(field: string, subComponentIndex: number): string {
    if (!field) {
      return '';
    }

    const subComponents = field.split(SUBCOMPONENT_DELIMITER);
    if (subComponentIndex < 0 || subComponentIndex >= subComponents.length) {
      return '';
    }
    return subComponents[subComponentIndex] || '';
  }
}

/**
 * 创建默认 HL7 解析器
 */
export function createHL7Parser(options?: HL7ParserOptions): HL7Parser {
  return new HL7Parser(options);
}
