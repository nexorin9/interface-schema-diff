/**
 * HL7 v2.x 消息结构接口定义
 * 定义解析后的 HL7 消息各段数据结构
 */

/** HL7 段标识符枚举 */
export enum HL7SegmentType {
  MSH = 'MSH', // Message Header
  PID = 'PID', // Patient Identification
  OBR = 'OBR', // Observation Request
  OBX = 'OBX', // Observation Result
  NK1 = 'NK1', // Next of Kin
  ORC = 'ORC', // Common Order
  AL1 = 'AL1', // Allergy Information
  DG1 = 'DG1', // Diagnosis
  PR1 = 'PR1', // Procedure
  Z段 = 'Z', // 自定义段
}

/** MSH 段 - 消息头 */
export interface MSHSegment {
  encodingCharacters: string; // MSH-1: 编码字符（通常是 ^~\&）
  sendingApplication: string; // MSH-3: 发送应用
  sendingFacility: string; // MSH-4: 发送机构
  receivingApplication: string; // MSH-5: 接收应用
  receivingFacility: string; // MSH-6: 接收机构
  messageType: string; // MSH-9: 消息类型（如 ORM^O01）
  messageControlId: string; // MSH-10: 消息控制ID
  processingId: string; // MSH-11: 处理ID
  versionId: string; // MSH-12: 版本ID
  timestamp: string; // MSH-7: 消息时间戳
  security: string; // MSH-8: 安全字段
  sequenceNum: string; // MSH-16: 序列号
}

/** PID 段 - 患者信息 */
export interface PIDSegment {
  patientId: string; // PID-3: 患者ID
  patientIdentifierList: string[];
  patientName: string; // PID-5: 患者姓名
  mothersMaidenName: string; // PID-6: 母亲姓氏
  dateOfBirth: string; // PID-7: 出生日期
  gender: string; // PID-8: 性别
  patientAlias: string; // PID-9: 患者别名
  race: string; // PID-10: 种族
  patientAddress: string; // PID-11: 地址
  countryCode: string; // PID-12: 国家代码
  phoneNumberHome: string; // PID-13: 家庭电话
  phoneNumberBusiness: string; // PID-14: 办公电话
  primaryLanguage: string; // PID-15: 主要语言
  maritalStatus: string; // PID-16: 婚姻状况
  religion: string; // PID-17: 宗教
  patientAccountNumber: string; // PID-18: 患者账号
}

/** OBR 段 - 观察请求（检验医嘱） */
export interface OBRSegment {
  placerOrderNumber: string; // OBR-3: 检验订单号（ placer order number）
  fillerOrderNumber: string; // OBR-4: 填充号
  universalServiceId: string; // OBR-4: 检验项目代码
  priority: string; // OBR-5: 优先级
  requestedDatetime: string; // OBR-6: 要求日期时间
  observationDateTime: string; // OBR-7: 观察日期时间
  observationEndDateTime: string; // OBR-8: 观察结束日期时间
  collectionVolume: string; // OBR-11: 采集量
  collectorIdentifier: string; // OBR-12: 采集者ID
  specimenActionCode: string; // OBR-15: 标本动作代码
  dangerCode: string; // OBR-16: 危险代码
  relevantClinicalInfo: string; // OBR-17: 相关临床信息
  specimenReceivedDateTime: string; // OBR-22: 标本接收日期时间
  orderingProvider: string; // OBR-16: 医嘱提供者
  orderCallbackPhoneNumber: string; // OBR-17: 医嘱回电电话
  diagnosticServSectinId: string; // OBR-18: 诊断服务section ID
  resultStatus: string; // OBR-25: 结果状态
  parentResult: string; // OBR-26: 父结果
  transportationMode: string; // OBR-29: 运输方式
  reasonForStudy: string; // OBR-31: 检查原因
  resultReportStatusChg: string; // OBR-32: 结果报告状态变更
  chargeToPractice: string; // OBR-33: 收费
  diagnosisCode: string[]; // OBR-34: 诊断代码
}

/** OBX 段 - 观察结果（检验结果） */
export interface OBXSegment {
  setId: string; // OBX-1: 序列ID
  valueType: string; // OBX-2: 值类型（如 NM: 数值, ST: 字符串, CD: 代码等）
  observationIdentifier: string; // OBX-3: 观察项目代码
  observationSubId: string; // OBX-4: 观察子ID
  observationValue: string; // OBX-5: 观察结果值
  units: string; // OBX-6: 单位
  referenceRange: string; // OBX-7: 参考范围
  abnormalFlags: string; // OBX-8: 异常标志（H/L/N/W等）
  probability: string; // OBX-9: 概率
  natureOfAbnormalTest: string; // OBX-10: 异常测试性质
  resultStatus: string; // OBX-11: 结果状态（F: Final, P: Preliminary）
  observeResultLastValueChg: string; // OBX-12: 观察结果最后值变更
  userDefinedAccessChecks: string; // OBX-13: 用户定义访问检查
  observationDateTime: string; // OBX-14: 观察日期时间
  producersId: string; // OBX-15: 生产者ID
  responsibleObserver: string; // OBX-16: 负责人
  observationMethod: string; // OBX-17: 观察方法
  equipmentModel: string; // OBX-18: 设备型号
  dateTimeOfAnalysis: string; // OBX-19: 分析日期时间
}

/** NK1 段 - 下 Kin 信息 */
export interface NK1Segment {
  setId: string; // NK1-1: 序列ID
  name: string; // NK1-2: 姓名
  relationship: string; // NK1-3: 关系
  address: string; // NK1-4: 地址
  phoneNumber: string; // NK1-5: 电话
  contactRole: string; // NK1-7: 联系角色
  startDate: string; // NK1-13: 开始日期
  endDate: string; // NK1-14: 结束日期
}

/** 解析后的 HL7 消息完整结构 */
export interface HL7Message {
  /** 原始报文 */
  rawMessage: string;
  /** 消息类型（如 ORM^O01, ORU^R01） */
  messageType: string;
  /** 消息控制ID */
  messageControlId: string;
  /** 消息时间戳 */
  timestamp: string;
  /** MSH 段 */
  msh?: MSHSegment;
  /** PID 段（患者信息） */
  pid?: PIDSegment;
  /** OBR 段列表（观察请求） */
  obrList: OBRSegment[];
  /** OBX 段列表（观察结果） */
  obxList: OBXSegment[];
  /** NK1 段列表（联系人） */
  nk1List: NK1Segment[];
  /** 所有原始段（未解析的原始数据） */
  rawSegments: Map<string, string[]>;
  /** 解析警告信息 */
  warnings: string[];
  /** 是否解析成功 */
  isValid: boolean;
  /** 解析错误信息 */
  errors: string[];
}

/** 提取的关键字段（标准化输出） */
export interface HL7ExtractedFields {
  /** 发送应用 */
  sendingApplication: string;
  /** 发送机构 */
  sendingFacility: string;
  /** 接收应用 */
  receivingApplication: string;
  /** 接收机构 */
  receivingFacility: string;
  /** 患者ID */
  patientId: string;
  /** 患者姓名 */
  patientName: string;
  /** 检验订单号列表 */
  placerOrderNumbers: string[];
  /** 检验项目代码列表 */
  observationIdentifiers: string[];
  /** 检验结果值列表 */
  observationValues: string[];
  /** 结果单位列表 */
  units: string[];
  /** 参考范围列表 */
  referenceRanges: string[];
  /** 异常标志列表 */
  abnormalFlags: string[];
  /** 消息时间戳 */
  messageTimestamp: string;
}

/** HL7 解析器选项 */
export interface HL7ParserOptions {
  /** 是否忽略解析错误，继续解析 */
  continueOnError?: boolean;
  /** 验证消息头部的分隔符 */
  validateMSH?: boolean;
  /** 默认编码字符 */
  encodingCharacters?: string;
}
