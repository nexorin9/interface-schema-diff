/**
 * JSON 报文解析器
 * 支持解析 FHIR DiagnosticReport、Observation 资源格式
 * 以及 HIS/LIS 接口常用的自定义 JSON 格式
 */

import {
  JSONMessage,
  JSONPatient,
  JSONOrder,
  JSONResult,
  JSONExtractedFields,
  JSONParserOptions,
  JSONMessageType,
  FHIRDiagnosticReport,
  FHIRObservation,
  FHIRCodeableConcept,
  FHIRQuantity,
  FHIRReference,
} from './IJsonMessage';

/** 默认 JSON 解析选项 */
const DEFAULT_OPTIONS: Required<JSONParserOptions> = {
  continueOnError: true,
  validateRequired: false,
  fhirMode: false,
};

/**
 * JSON 报文解析器
 */
export class JSONParser {
  private options: Required<JSONParserOptions>;

  constructor(options: JSONParserOptions = {}) {
    this.options = {
      continueOnError: options.continueOnError ?? DEFAULT_OPTIONS.continueOnError,
      validateRequired: options.validateRequired ?? DEFAULT_OPTIONS.validateRequired,
      fhirMode: options.fhirMode ?? DEFAULT_OPTIONS.fhirMode,
    };
  }

  /**
   * 解析 JSON 报文
   * @param rawMessage 原始 JSON 报文字符串
   * @returns 解析后的 JSONMessage 对象
   */
  parse(rawMessage: string): JSONMessage {
    const message: JSONMessage = {
      rawMessage,
      messageType: JSONMessageType.UNKNOWN,
      messageId: '',
      timestamp: '',
      patient: undefined,
      orders: [],
      results: [],
      rawFields: new Map(),
      warnings: [],
      isValid: true,
      errors: [],
    };

    if (!rawMessage || rawMessage.trim().length === 0) {
      message.errors.push('消息为空或格式无效');
      message.isValid = false;
      return message;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawMessage);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      message.errors.push(`JSON 解析失败: ${errorMsg}`);
      message.isValid = false;
      return message;
    }

    if (!parsed || typeof parsed !== 'object') {
      message.errors.push('JSON 解析结果无效');
      message.isValid = false;
      return message;
    }

    // 记录原始字段
    this.recordRawFields(parsed, message.rawFields);

    // 自动识别消息类型并解析
    const detectedType = this.detectMessageType(parsed);
    message.messageType = detectedType;

    // 提取消息ID和时间戳
    this.extractMessageMeta(parsed, message);

    // 根据消息类型选择解析策略
    try {
      if (this.isFHIRResource(parsed)) {
        this.parseFHIRResource(parsed, message);
      } else {
        switch (detectedType) {
          case JSONMessageType.ORDER:
            this.parseOrderMessage(parsed, message);
            break;
          case JSONMessageType.RESULT:
            this.parseResultMessage(parsed, message);
            break;
          case JSONMessageType.PATIENT:
            this.parsePatientMessage(parsed, message);
            break;
          default:
            this.parseGenericMessage(parsed, message);
        }
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      message.errors.push(`JSON 解析异常: ${errorMsg}`);
      if (!this.options.continueOnError) {
        message.isValid = false;
      }
    }

    return message;
  }

  /**
   * 从报文提取关键字段（标准化输出）
   * @param rawMessage 原始 JSON 报文
   * @returns 提取的关键字段
   */
  extractFields(rawMessage: string): JSONExtractedFields {
    const message = this.parse(rawMessage);
    return this.messageToExtractedFields(message);
  }

  /**
   * 检测消息是否为 FHIR 资源
   */
  private isFHIRResource(obj: Record<string, unknown>): boolean {
    const resourceType = obj.resourceType;
    if (typeof resourceType === 'string') {
      return ['DiagnosticReport', 'Observation', 'Patient', 'ServiceRequest'].includes(
        resourceType
      );
    }
    return false;
  }

  /**
   * 解析 FHIR 资源
   */
  private parseFHIRResource(obj: Record<string, unknown>, message: JSONMessage): void {
    const resourceType = obj.resourceType as string;

    switch (resourceType) {
      case 'DiagnosticReport':
        this.parseFHIRDiagnosticReport(obj as unknown as FHIRDiagnosticReport, message);
        break;
      case 'Observation':
        this.parseFHIRObservation(obj as unknown as FHIRObservation, message);
        break;
      case 'Patient':
        this.parseFHIRPatient(obj, message);
        break;
      case 'ServiceRequest':
        this.parseFHIRServiceRequest(obj, message);
        break;
      default:
        message.warnings.push(`不支持的 FHIR 资源类型: ${resourceType}`);
        this.parseGenericMessage(obj, message);
    }
  }

  /**
   * 解析 FHIR DiagnosticReport
   */
  private parseFHIRDiagnosticReport(report: FHIRDiagnosticReport, message: JSONMessage): void {
    message.fhirResource = report;

    // 解析 subject (患者信息)
    if (report.subject) {
      const subject = report.subject as FHIRReference;
      message.patient = {
        patientId: this.extractIdFromReference(subject.reference) || '',
        patientName: subject.display || '',
        gender: '',
        dateOfBirth: '',
        phoneNumber: '',
        address: '',
      };
    }

    // 解析 result (结果引用列表)
    if (report.result && Array.isArray(report.result)) {
      for (const ref of report.result) {
        if (ref && typeof ref === 'object') {
          const refObj = ref as FHIRReference;
          message.results.push({
            testCode: this.extractIdFromReference(refObj.reference) || '',
            testName: refObj.display || '',
            resultValue: '',
            resultUnit: '',
            referenceRange: '',
            abnormalFlag: '',
            resultDatetime: report.effectiveDateTime || report.issued || '',
            resultStatus: report.status || '',
            performer: this.extractPerformerNames(report.performer),
          });
        }
      }
    }

    // 解析 observation (直接包含的观察结果)
    if (report.observation && Array.isArray(report.observation)) {
      for (const obs of report.observation) {
        if (obs && typeof obs === 'object') {
          const result = this.convertFHIRObservationToResult(obs as FHIRObservation);
          message.results.push(result);
        }
      }
    }
  }

  /**
   * 解析 FHIR Observation
   */
  private parseFHIRObservation(obs: FHIRObservation, message: JSONMessage): void {
    message.fhirResource = obs;

    // 解析 subject (患者信息)
    if (obs.subject) {
      const subject = obs.subject as FHIRReference;
      if (!message.patient) {
        message.patient = {
          patientId: this.extractIdFromReference(subject.reference) || '',
          patientName: subject.display || '',
          gender: '',
          dateOfBirth: '',
          phoneNumber: '',
          address: '',
        };
      }
    }

    //转换为结果
    const result = this.convertFHIRObservationToResult(obs);
    message.results.push(result);
  }

  /**
   * 解析 FHIR Patient
   */
  private parseFHIRPatient(obj: Record<string, unknown>, message: JSONMessage): void {
    message.patient = {
      patientId: this.extractStringValue(obj, ['id', 'identifier']) || '',
      patientName: this.extractPatientName(obj),
      gender: this.extractStringValue(obj, ['gender']) || '',
      dateOfBirth: this.extractStringValue(obj, ['birthDate']) || '',
      phoneNumber: this.extractPhoneNumber(obj),
      address: this.extractAddress(obj),
    };
  }

  /**
   * 解析 FHIR ServiceRequest (医嘱)
   */
  private parseFHIRServiceRequest(obj: Record<string, unknown>, message: JSONMessage): void {
    const code = obj.code as FHIRCodeableConcept | undefined;
    const subject = obj.subject as FHIRReference | undefined;

    message.orders.push({
      orderId: this.extractStringValue(obj, ['id', 'identifier']) || '',
      orderType: this.extractStringValue(obj, ['intent']) || '',
      orderCode: code?.coding?.[0]?.code || '',
      orderName: code?.text || code?.coding?.[0]?.display || '',
      orderDatetime: this.extractStringValue(obj, ['authoredOn', 'created']) || '',
      orderingProvider: this.extractStringValue(obj, ['requester']) || '',
      department: '',
      specimenType: this.extractStringValue(obj, ['specimen']) || '',
      priority: this.extractStringValue(obj, ['priority']) || '',
    });

    // 同时提取患者信息
    if (subject) {
      message.patient = {
        patientId: this.extractIdFromReference(subject.reference) || '',
        patientName: subject.display || '',
        gender: '',
        dateOfBirth: '',
        phoneNumber: '',
        address: '',
      };
    }
  }

  /**
   * 将 FHIR Observation 转换为结果格式
   */
  private convertFHIRObservationToResult(obs: FHIRObservation): JSONResult {
    const code = obs.code as FHIRCodeableConcept | undefined;
    const valueQty = obs.valueQuantity as FHIRQuantity | undefined;

    let abnormalFlag = '';
    if (obs.interpretation && Array.isArray(obs.interpretation)) {
      for (const interp of obs.interpretation) {
        if (interp.coding && interp.coding.length > 0) {
          abnormalFlag = interp.coding[0].code || '';
          break;
        }
      }
    }

    let referenceRange = '';
    if (obs.referenceRange && Array.isArray(obs.referenceRange) && obs.referenceRange.length > 0) {
      const rr = obs.referenceRange[0];
      if (rr.text) {
        referenceRange = rr.text;
      } else if (rr.low || rr.high) {
        const low = rr.low?.value?.toString() || '';
        const high = rr.high?.value?.toString() || '';
        const unit = rr.low?.unit || rr.high?.unit || '';
        referenceRange = `${low}-${high} ${unit}`.trim();
      }
    }

    return {
      testCode: code?.coding?.[0]?.code || '',
      testName: code?.text || code?.coding?.[0]?.display || '',
      resultValue: valueQty?.value?.toString() || obs.valueString || '',
      resultUnit: valueQty?.unit || '',
      referenceRange,
      abnormalFlag,
      resultDatetime: obs.effectiveDateTime || obs.issued || '',
      resultStatus: obs.status || '',
      performer: this.extractPerformerNames(obs.performer),
    };
  }

  /**
   * 检测消息类型
   */
  private detectMessageType(obj: Record<string, unknown>): JSONMessageType {
    // FHIR 资源类型检测
    if (this.isFHIRResource(obj)) {
      const resourceType = obj.resourceType as string;
      if (resourceType === 'DiagnosticReport') {
        return JSONMessageType.DIAGNOSTIC_REPORT;
      }
      if (resourceType === 'Observation') {
        return JSONMessageType.OBSERVATION;
      }
      if (resourceType === 'Patient') {
        return JSONMessageType.PATIENT;
      }
      if (resourceType === 'ServiceRequest') {
        return JSONMessageType.ORDER;
      }
    }

    // 自定义 JSON 格式检测
    const keyLower = JSON.stringify(obj).toLowerCase();

    if (
      keyLower.includes('order') ||
      keyLower.includes('servicerequest') ||
      keyLower.includes('request')
    ) {
      return JSONMessageType.ORDER;
    }
    if (
      keyLower.includes('result') ||
      keyLower.includes('report') ||
      keyLower.includes('observation')
    ) {
      return JSONMessageType.RESULT;
    }
    if (keyLower.includes('patient') || keyLower.includes('person')) {
      return JSONMessageType.PATIENT;
    }

    // 进一步检查内容
    if (obj.orderId || obj.OrderId || obj.order_id) {
      return JSONMessageType.ORDER;
    }
    if (obj.result || obj.Result || obj.results || obj.Results) {
      return JSONMessageType.RESULT;
    }
    if (obj.patientId || obj.PatientId || obj.patient_id) {
      return JSONMessageType.PATIENT;
    }

    return JSONMessageType.UNKNOWN;
  }

  /**
   * 提取消息元数据
   */
  private extractMessageMeta(obj: Record<string, unknown>, message: JSONMessage): void {
    // 提取消息ID
    message.messageId =
      this.extractStringValue(obj, [
        'id',
        'identifier',
        'messageId',
        'messageID',
        'orderId',
        'OrderId',
        'order_id',
      ]) || '';

    // 提取时间戳
    message.timestamp =
      this.extractStringValue(obj, [
        'timestamp',
        'time',
        'datetime',
        'createTime',
        'createTime',
        'date',
        'effectiveDateTime',
        'authoredOn',
        'created',
        'issued',
        'orderDatetime',
        'orderDateTime',
        'resultDatetime',
        'resultDateTime',
      ]) || '';
  }

  /**
   * 解析检验申请消息
   */
  private parseOrderMessage(obj: Record<string, unknown>, message: JSONMessage): void {
    // 解析患者信息
    const patientData = this.getObjectValue(obj, ['patient', 'Patient', 'patientInfo', 'subject']);
    if (patientData && typeof patientData === 'object') {
      message.patient = this.parsePatient(patientData as Record<string, unknown>);
    }

    // 解析医嘱列表
    const ordersData = this.getObjectOrArrayValue(obj, [
      'orders',
      'orderList',
      'OrderList',
      'order',
      'Order',
      'Orders',
      'items',
    ]);
    if (ordersData) {
      const orderArray = this.ensureArray(ordersData, 'Order');
      for (const orderData of orderArray) {
        if (orderData && typeof orderData === 'object') {
          const order = this.parseOrder(orderData as Record<string, unknown>);
          if (order) {
            message.orders.push(order);
          }
        }
      }
    } else if (obj.orderId || obj.OrderId || obj.order_id) {
      //订单字段直接在根级别时（如 orderId, orderCode 在根对象上）
      const order = this.parseOrder(obj);
      if (order) {
        message.orders.push(order);
      }
    }
  }

  /**
   * 解析检验结果消息
   */
  private parseResultMessage(obj: Record<string, unknown>, message: JSONMessage): void {
    // 解析患者信息
    const patientData = this.getObjectValue(obj, ['patient', 'Patient', 'patientInfo', 'subject']);
    if (patientData && typeof patientData === 'object') {
      message.patient = this.parsePatient(patientData as Record<string, unknown>);
    }

    // 解析医嘱信息
    const orderData = this.getObjectOrArrayValue(obj, [
      'order',
      'Order',
      'orderInfo',
      'serviceRequest',
    ]);
    if (orderData) {
      const orderArray = this.ensureArray(orderData, 'Order');
      for (const o of orderArray) {
        if (o && typeof o === 'object') {
          const order = this.parseOrder(o as Record<string, unknown>);
          if (order) {
            message.orders.push(order);
          }
        }
      }
    }

    // 解析结果列表
    const resultsData = this.getObjectOrArrayValue(obj, [
      'results',
      'resultList',
      'ResultList',
      'result',
      'Result',
      'observations',
      'ObservationList',
      'Results',
      'items',
    ]);
    if (resultsData) {
      const resultArray = this.ensureArray(resultsData, 'Result');
      for (const resultData of resultArray) {
        if (resultData && typeof resultData === 'object') {
          const result = this.parseResult(resultData as Record<string, unknown>);
          if (result) {
            message.results.push(result);
          }
        }
      }
    }
  }

  /**
   * 解析患者信息消息
   */
  private parsePatientMessage(obj: Record<string, unknown>, message: JSONMessage): void {
    message.patient = this.parsePatient(obj);
  }

  /**
   * 通用解析（当类型未知时）
   */
  private parseGenericMessage(obj: Record<string, unknown>, message: JSONMessage): void {
    // 尝试提取患者信息
    const patientData = this.getObjectValue(obj, ['patient', 'Patient', 'patientInfo', 'subject']);
    if (patientData && typeof patientData === 'object') {
      message.patient = this.parsePatient(patientData as Record<string, unknown>);
    }

    // 尝试提取医嘱
    const ordersData = this.getObjectOrArrayValue(obj, [
      'orders',
      'orderList',
      'order',
      'Order',
      'Orders',
      'items',
    ]);
    if (ordersData) {
      const orderArray = this.ensureArray(ordersData, 'Order');
      for (const orderData of orderArray) {
        if (orderData && typeof orderData === 'object') {
          const order = this.parseOrder(orderData as Record<string, unknown>);
          if (order) {
            message.orders.push(order);
          }
        }
      }
    }

    // 尝试提取结果
    const resultsData = this.getObjectOrArrayValue(obj, [
      'results',
      'resultList',
      'result',
      'Result',
      'Results',
      'observations',
      'items',
    ]);
    if (resultsData) {
      const resultArray = this.ensureArray(resultsData, 'Result');
      for (const resultData of resultArray) {
        if (resultData && typeof resultData === 'object') {
          const result = this.parseResult(resultData as Record<string, unknown>);
          if (result) {
            message.results.push(result);
          }
        }
      }
    }

    if (message.orders.length === 0 && message.results.length === 0 && !message.patient) {
      message.warnings.push('无法从 JSON 中提取标准字段，内容可能使用了非标准结构');
    }
  }

  /**
   * 解析患者信息
   */
  private parsePatient(data: Record<string, unknown>): JSONPatient | undefined {
    return {
      patientId:
        this.extractStringValue(data, [
          'patientId',
          'patientID',
          'id',
          'PatientID',
          'patient_id',
          'identifier',
        ]) || '',
      patientName:
        this.extractStringValue(data, [
          'patientName',
          'name',
          'patient_name',
          'Name',
          'PatientName',
          'display',
        ]) || '',
      gender: this.extractStringValue(data, ['gender', 'sex', 'Gender', 'Sex']) || '',
      dateOfBirth:
        this.extractStringValue(data, [
          'dateOfBirth',
          'birthDate',
          'birthday',
          'dob',
          'DateOfBirth',
          'BirthDate',
        ]) || '',
      phoneNumber:
        this.extractStringValue(data, [
          'phoneNumber',
          'phone',
          'telephone',
          'PhoneNumber',
          'Mobile',
          'telecom',
        ]) || '',
      address:
        this.extractStringValue(data, ['address', 'Address', 'patientAddress', 'location']) || '',
    };
  }

  /**
   * 解析医嘱信息
   */
  private parseOrder(data: Record<string, unknown>): JSONOrder | undefined {
    return {
      orderId:
        this.extractStringValue(data, [
          'orderId',
          'orderID',
          'order_id',
          'OrderID',
          'OrderId',
          'accessionNumber',
          'id',
          'identifier',
        ]) || '',
      orderType:
        this.extractStringValue(data, ['orderType', 'order_type', 'OrderType', 'type', 'intent']) ||
        '',
      orderCode:
        this.extractStringValue(data, [
          'orderCode',
          'orderCode',
          'order_code',
          'OrderCode',
          'testCode',
          'serviceCode',
          'code',
        ]) || '',
      orderName:
        this.extractStringValue(data, [
          'orderName',
          'order_name',
          'OrderName',
          'testName',
          'serviceName',
          'display',
        ]) || '',
      orderDatetime:
        this.extractStringValue(data, [
          'orderDatetime',
          'orderDateTime',
          'order_time',
          'OrderDatetime',
          'orderDate',
          'authoredOn',
          'created',
        ]) || '',
      orderingProvider:
        this.extractStringValue(data, [
          'orderingProvider',
          'ordering_provider',
          'provider',
          'doctor',
          'Doctor',
          'Physician',
          'requester',
        ]) || '',
      department:
        this.extractStringValue(data, ['department', 'dept', 'Department', 'Dept', 'orderDept']) ||
        '',
      specimenType:
        this.extractStringValue(data, [
          'specimenType',
          'specimen_type',
          'SpecimenType',
          'specimen',
          'SampleType',
        ]) || '',
      priority: this.extractStringValue(data, ['priority', 'Priority', 'urgency', 'urgent']) || '',
    };
  }

  /**
   * 解析检验结果
   */
  private parseResult(data: Record<string, unknown>): JSONResult | undefined {
    return {
      testCode:
        this.extractStringValue(data, [
          'testCode',
          'test_code',
          'TestCode',
          'code',
          'itemCode',
          'ItemCode',
          'observationCode',
          'identifier',
        ]) || '',
      testName:
        this.extractStringValue(data, [
          'testName',
          'test_name',
          'TestName',
          'name',
          'itemName',
          'ItemName',
          'observationName',
          'display',
        ]) || '',
      resultValue:
        this.extractStringValue(data, [
          'resultValue',
          'result_value',
          'ResultValue',
          'value',
          'Result',
          'observationValue',
          'quantity',
        ]) || '',
      resultUnit:
        this.extractStringValue(data, [
          'resultUnit',
          'result_unit',
          'ResultUnit',
          'unit',
          'Unit',
          'units',
        ]) || '',
      referenceRange:
        this.extractStringValue(data, [
          'referenceRange',
          'reference_range',
          'ReferenceRange',
          'range',
          'Reference',
          'normalRange',
        ]) || '',
      abnormalFlag:
        this.extractStringValue(data, [
          'abnormalFlag',
          'abnormal_flag',
          'AbnormalFlag',
          'flag',
          'abnormal',
          'Abnormal',
          'interpretation',
        ]) || '',
      resultDatetime:
        this.extractStringValue(data, [
          'resultDatetime',
          'resultDateTime',
          'result_time',
          'ResultDatetime',
          'observationDateTime',
          'effectiveDateTime',
          'issued',
        ]) || '',
      resultStatus:
        this.extractStringValue(data, [
          'resultStatus',
          'result_status',
          'ResultStatus',
          'status',
        ]) || '',
      performer:
        this.extractStringValue(data, ['performer', 'Performer', 'operator', 'analyst']) || '',
    };
  }

  /**
   * 将解析后的消息转换为标准字段格式
   */
  private messageToExtractedFields(message: JSONMessage): JSONExtractedFields {
    return {
      patientId: message.patient?.patientId || '',
      patientName: message.patient?.patientName || '',
      orderIds: message.orders.map(o => o.orderId).filter(s => s),
      testCodes: message.results.map(r => r.testCode).filter(s => s),
      resultValues: message.results.map(r => r.resultValue).filter(s => s),
      resultUnits: message.results.map(r => r.resultUnit).filter(s => s),
      referenceRanges: message.results.map(r => r.referenceRange).filter(s => s),
      abnormalFlags: message.results.map(r => r.abnormalFlag).filter(s => s),
      messageTimestamp: message.timestamp,
    };
  }

  /**
   * 确保值是数组格式
   */
  private ensureArray(value: unknown, itemKey: string): unknown[] {
    if (Array.isArray(value)) {
      return value;
    }
    if (typeof value === 'object' && value !== null) {
      const obj = value as Record<string, unknown>;
      const singularKey = itemKey;
      const pluralKey = itemKey + 's';
      if (Array.isArray(obj[pluralKey])) {
        return obj[pluralKey] as unknown[];
      }
      if (Array.isArray(obj[singularKey])) {
        return obj[singularKey] as unknown[];
      }
    }
    return [value];
  }

  /**
   * 记录原始字段
   */
  private recordRawFields(obj: Record<string, unknown>, rawFields: Map<string, string>): void {
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        rawFields.set(key, value);
      } else if (typeof value === 'number' || typeof value === 'boolean') {
        rawFields.set(key, String(value));
      }
    }
  }

  /**
   * 安全获取字符串值
   */
  private extractStringValue(obj: Record<string, unknown>, keys: string[]): string {
    for (const key of keys) {
      const value = obj[key];
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
      if (typeof value === 'number' || typeof value === 'boolean') {
        return String(value);
      }
    }
    return '';
  }

  /**
   * 安全获取对象值
   */
  private getObjectValue(obj: Record<string, unknown>, keys: string[]): unknown | null {
    for (const key of keys) {
      const value = obj[key];
      if (typeof value === 'object' && value !== null) {
        return value;
      }
    }
    return null;
  }

  /**
   * 获取对象或数组值
   */
  private getObjectOrArrayValue(obj: Record<string, unknown>, keys: string[]): unknown | null {
    for (const key of keys) {
      const value = obj[key];
      if (typeof value === 'object' && value !== null) {
        return value;
      }
    }
    return null;
  }

  /**
   * 从 FHIR Reference 中提取 ID
   */
  private extractIdFromReference(reference?: string): string {
    if (!reference) {
      return '';
    }
    const parts = reference.split('/');
    return parts[parts.length - 1] || '';
  }

  /**
   * 提取 performer 名称列表
   */
  private extractPerformerNames(performer?: Array<FHIRReference> | Array<FHIRReference>): string {
    if (!performer || !Array.isArray(performer)) {
      return '';
    }
    return performer
      .map(p => p.display || this.extractIdFromReference(p.reference) || '')
      .filter(s => s)
      .join(', ');
  }

  /**
   * 提取患者姓名（支持多种格式）
   */
  private extractPatientName(obj: Record<string, unknown>): string {
    // 直接 name 字段
    const name = this.extractStringValue(obj, ['name', 'Name']);
    if (name) {
      return name;
    }

    // FHIR humanName 格式
    const nameObj = obj.name;
    if (Array.isArray(nameObj) && nameObj.length > 0) {
      const firstName = nameObj[0];
      if (typeof firstName === 'object' && firstName !== null) {
        const nameRecord = firstName as Record<string, unknown>;
        return this.extractStringValue(nameRecord, ['text', 'family', 'given']);
      }
    }

    return '';
  }

  /**
   * 提取电话号码
   */
  private extractPhoneNumber(obj: Record<string, unknown>): string {
    const phone = this.extractStringValue(obj, [
      'phoneNumber',
      'phone',
      'telephone',
      'PhoneNumber',
      'Mobile',
    ]);
    if (phone) {
      return phone;
    }

    // FHIR telecom 格式
    const telecom = obj.telecom;
    if (Array.isArray(telecom)) {
      for (const entry of telecom) {
        if (typeof entry === 'object' && entry !== null) {
          const entryObj = entry as Record<string, unknown>;
          const system = this.extractStringValue(entryObj, ['system']);
          if (system.toLowerCase() === 'phone') {
            return this.extractStringValue(entryObj, ['value']);
          }
        }
      }
    }

    return '';
  }

  /**
   * 提取地址
   */
  private extractAddress(obj: Record<string, unknown>): string {
    const address = this.extractStringValue(obj, ['address', 'Address', 'patientAddress']);
    if (address) {
      return address;
    }

    // FHIR address 格式
    const addrObj = obj.address;
    if (Array.isArray(addrObj) && addrObj.length > 0) {
      const firstAddr = addrObj[0];
      if (typeof firstAddr === 'object' && firstAddr !== null) {
        const addrRecord = firstAddr as Record<string, unknown>;
        const line = this.extractStringValue(addrRecord, ['text', 'line']);
        const city = this.extractStringValue(addrRecord, ['city']);
        const state = this.extractStringValue(addrRecord, ['state']);
        const postalCode = this.extractStringValue(addrRecord, ['postalCode']);
        return [line, city, state, postalCode].filter(s => s).join(', ');
      }
    }

    return '';
  }
}

/**
 * 创建默认 JSON 解析器
 */
export function createJSONParser(options?: JSONParserOptions): JSONParser {
  return new JSONParser(options);
}
