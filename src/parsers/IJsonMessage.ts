/**
 * JSON 消息结构接口定义
 * 定义解析后的 JSON 消息数据结构（支持 FHIR 和自定义 JSON 格式）
 */

/** JSON 消息资源类型枚举 */
export enum JSONMessageType {
  DIAGNOSTIC_REPORT = 'DiagnosticReport', // FHIR DiagnosticReport
  OBSERVATION = 'Observation', // FHIR Observation
  ORDER = 'order', // 检验申请
  RESULT = 'result', // 检验结果
  PATIENT = 'patient', // 患者信息
  UNKNOWN = 'unknown',
}

/** FHIR Resource Reference */
export interface FHIRReference {
  reference?: string;
  display?: string;
}

/** FHIR Codeable Concept */
export interface FHIRCodeableConcept {
  coding?: Array<{
    system?: string;
    code?: string;
    display?: string;
  }>;
  text?: string;
}

/** FHIR Quantity */
export interface FHIRQuantity {
  value?: number | string;
  unit?: string;
  system?: string;
  code?: string;
}

/** 患者信息段 */
export interface JSONPatient {
  patientId: string; // 患者ID
  patientName: string; // 患者姓名
  gender: string; // 性别
  dateOfBirth: string; // 出生日期
  phoneNumber: string; // 联系电话
  address: string; // 地址
}

/** 检验医嘱段 */
export interface JSONOrder {
  orderId: string; // 医嘱号/订单号
  orderType: string; // 医嘱类型
  orderCode: string; // 医嘱代码
  orderName: string; // 医嘱名称
  orderDatetime: string; // 医嘱时间
  orderingProvider: string; // 开医嘱医生
  department: string; // 科室
  specimenType: string; // 标本类型
  priority: string; // 优先级
}

/** 检验结果段 */
export interface JSONResult {
  testCode: string; // 检验项目代码
  testName: string; // 检验项目名称
  resultValue: string; // 结果值
  resultUnit: string; // 单位
  referenceRange: string; // 参考范围
  abnormalFlag: string; // 异常标志（H/L/N）
  resultDatetime: string; // 结果时间
  resultStatus: string; // 结果状态
  performer: string; // 检验者
}

/** FHIR Observation 结构 */
export interface FHIRObservation {
  id?: string;
  status?: string;
  category?: Array<FHIRCodeableConcept>;
  code?: FHIRCodeableConcept;
  subject?: FHIRReference;
  effectiveDateTime?: string;
  issued?: string;
  valueQuantity?: FHIRQuantity;
  valueString?: string;
  interpretation?: Array<FHIRCodeableConcept>;
  referenceRange?: Array<{
    low?: FHIRQuantity;
    high?: FHIRQuantity;
    text?: string;
  }>;
  performer?: Array<FHIRReference>;
}

/** FHIR DiagnosticReport 结构 */
export interface FHIRDiagnosticReport {
  id?: string;
  status?: string;
  category?: FHIRCodeableConcept;
  code?: FHIRCodeableConcept;
  subject?: FHIRReference;
  effectiveDateTime?: string;
  issued?: string;
  result?: Array<FHIRReference>;
  observation?: Array<FHIRObservation>;
  conclusion?: string;
  performer?: Array<FHIRReference>;
}

/** 解析后的 JSON 消息完整结构 */
export interface JSONMessage {
  /** 原始报文 */
  rawMessage: string;
  /** 消息类型 */
  messageType: JSONMessageType;
  /** 消息ID */
  messageId: string;
  /** 消息时间戳 */
  timestamp: string;
  /** 患者信息 */
  patient?: JSONPatient;
  /** 医嘱列表 */
  orders: JSONOrder[];
  /** 结果列表 */
  results: JSONResult[];
  /** FHIR 资源（如果适用） */
  fhirResource?: FHIRDiagnosticReport | FHIRObservation;
  /** 所有原始字段（key-value map） */
  rawFields: Map<string, string>;
  /** 解析警告信息 */
  warnings: string[];
  /** 是否解析成功 */
  isValid: boolean;
  /** 解析错误信息 */
  errors: string[];
}

/** 提取的关键字段（标准化输出） */
export interface JSONExtractedFields {
  /** 患者ID */
  patientId: string;
  /** 患者姓名 */
  patientName: string;
  /** 医嘱号列表 */
  orderIds: string[];
  /** 检验项目代码列表 */
  testCodes: string[];
  /** 检验结果值列表 */
  resultValues: string[];
  /** 结果单位列表 */
  resultUnits: string[];
  /** 参考范围列表 */
  referenceRanges: string[];
  /** 异常标志列表 */
  abnormalFlags: string[];
  /** 消息时间戳 */
  messageTimestamp: string;
}

/** JSON 解析器选项 */
export interface JSONParserOptions {
  /** 是否忽略解析错误，继续解析 */
  continueOnError?: boolean;
  /** 是否验证必需字段 */
  validateRequired?: boolean;
  /** 是否启用 FHIR 模式 */
  fhirMode?: boolean;
}
