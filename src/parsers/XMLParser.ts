/**
 * XML 报文解析器
 * 支持解析 HIS/LIS 接口常用 XML 报文格式（检验申请/结果 XML）
 */

import { parseString } from 'xml2js';
import {
  XMLMessage,
  XMLPatient,
  XMLOrder,
  XMLResult,
  XMLExtractedFields,
  XMLParserOptions,
  XMLMessageType,
} from './IXmlMessage';

/** 默认 XML 解析选项 */
const DEFAULT_OPTIONS: Required<XMLParserOptions> = {
  continueOnError: true,
  validateRequired: false,
  defaultNamespace: '',
};

/**
 * 将 xml2js 的回调式 parseString 转为 Promise
 */
function parseXMLAsync(xml: string, options?: object): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    parseString(xml, options || {}, (err, result) => {
      if (err) {
        reject(err);
      } else {
        resolve(result as Record<string, unknown>);
      }
    });
  });
}

/**
 * XML 报文解析器
 */
export class XMLParser {
  private options: Required<XMLParserOptions>;

  constructor(options: XMLParserOptions = {}) {
    this.options = {
      continueOnError: options.continueOnError ?? DEFAULT_OPTIONS.continueOnError,
      validateRequired: options.validateRequired ?? DEFAULT_OPTIONS.validateRequired,
      defaultNamespace: options.defaultNamespace ?? DEFAULT_OPTIONS.defaultNamespace,
    };
  }

  /**
   * 解析 XML 报文
   * @param rawMessage 原始 XML 报文字符串
   * @returns 解析后的 XMLMessage 对象
   */
  async parse(rawMessage: string): Promise<XMLMessage> {
    const message: XMLMessage = {
      rawMessage,
      messageType: XMLMessageType.UNKNOWN,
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

    try {
      const parsed = await parseXMLAsync(rawMessage, {
        explicitArray: false,
        ignoreAttrs: true,
        trim: true,
      });

      if (!parsed || typeof parsed !== 'object') {
        message.errors.push('XML 解析结果无效');
        message.isValid = false;
        return message;
      }

      // 自动识别消息类型并解析
      const rootKey = Object.keys(parsed)[0];
      if (!rootKey) {
        message.errors.push('无法识别 XML 根元素');
        message.isValid = false;
        return message;
      }

      const root = (parsed as Record<string, unknown>)[rootKey];
      message.messageType = this.detectMessageType(rootKey, root);

      // 提取消息ID和时间戳
      this.extractMessageMeta(root, message);

      // 根据消息类型选择解析策略
      switch (message.messageType) {
        case XMLMessageType.ORDER:
          this.parseOrderMessage(root, message);
          break;
        case XMLMessageType.RESULT:
          this.parseResultMessage(root, message);
          break;
        case XMLMessageType.PATIENT:
          this.parsePatientMessage(root, message);
          break;
        default:
          this.parseGenericMessage(root, message);
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      message.errors.push(`XML 解析失败: ${errorMsg}`);
      // 解析异常时始终标记为无效（continueOnError 仅适用于部分解析场景）
      message.isValid = false;
    }

    return message;
  }

  /**
   * 同步解析版本（使用回调）
   */
  parseSync(rawMessage: string): XMLMessage {
    const message: XMLMessage = {
      rawMessage,
      messageType: XMLMessageType.UNKNOWN,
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

    const parseResult: { error: Error | null; data: Record<string, unknown> | null } = {
      error: null,
      data: null,
    };

    // 同步解析（使用 xml2js 的回调模式）
    parseString(
      rawMessage,
      {
        explicitArray: false,
        ignoreAttrs: true,
        trim: true,
      },
      (err: unknown, result: unknown) => {
        if (err) {
          parseResult.error = err as Error;
        } else {
          parseResult.data = result as Record<string, unknown>;
        }
      }
    );

    if (parseResult.error) {
      message.errors.push(`XML 解析失败: ${parseResult.error.message}`);
      if (!this.options.continueOnError) {
        message.isValid = false;
      }
      return message;
    }

    const parsed = parseResult.data;

    if (!parsed || typeof parsed !== 'object') {
      message.errors.push('XML 解析结果无效');
      message.isValid = false;
      return message;
    }

    const rootKey = Object.keys(parsed)[0];
    if (!rootKey) {
      message.errors.push('无法识别 XML 根元素');
      message.isValid = false;
      return message;
    }

    const root = parsed[rootKey];
    message.messageType = this.detectMessageType(rootKey, root);
    this.extractMessageMeta(root, message);

    switch (message.messageType) {
      case XMLMessageType.ORDER:
        this.parseOrderMessage(root, message);
        break;
      case XMLMessageType.RESULT:
        this.parseResultMessage(root, message);
        break;
      case XMLMessageType.PATIENT:
        this.parsePatientMessage(root, message);
        break;
      default:
        this.parseGenericMessage(root, message);
    }

    return message;
  }

  /**
   * 从报文提取关键字段（标准化输出）
   * @param rawMessage 原始 XML 报文
   * @returns 提取的关键字段
   */
  async extractFields(rawMessage: string): Promise<XMLExtractedFields> {
    const message = await this.parse(rawMessage);
    return this.messageToExtractedFields(message);
  }

  /**
   * 检测消息类型
   */
  private detectMessageType(rootKey: string, root: unknown): XMLMessageType {
    const keyLower = rootKey.toLowerCase();

    if (keyLower.includes('order') || keyLower.includes('request') || keyLower.includes('apply')) {
      return XMLMessageType.ORDER;
    }
    if (
      keyLower.includes('result') ||
      keyLower.includes('report') ||
      keyLower.includes('response')
    ) {
      return XMLMessageType.RESULT;
    }
    if (keyLower.includes('patient') || keyLower.includes('person')) {
      return XMLMessageType.PATIENT;
    }

    // 进一步检查内容
    if (typeof root === 'object' && root !== null) {
      const rootObj = root as Record<string, unknown>;
      if (rootObj.orderId || rootObj.OrderID || rootObj.order_id) {
        return XMLMessageType.ORDER;
      }
      if (rootObj.result || rootObj.Result || rootObj.results || rootObj.Results) {
        return XMLMessageType.RESULT;
      }
      if (rootObj.patientId || rootObj.PatientID || rootObj.patient_id) {
        return XMLMessageType.PATIENT;
      }
    }

    return XMLMessageType.UNKNOWN;
  }

  /**
   * 提取消息元数据
   */
  private extractMessageMeta(root: unknown, message: XMLMessage): void {
    if (typeof root !== 'object' || root === null) {
      return;
    }

    const obj = root as Record<string, unknown>;

    // 提取消息ID
    message.messageId =
      this.getStringValue(obj, ['messageId', 'messageID', 'id', 'MessageID', 'MessageId']) || '';
    message.timestamp =
      this.getStringValue(obj, [
        'timestamp',
        'time',
        'datetime',
        'createTime',
        'createTime',
        'MessageTime',
      ]) || '';

    // 记录原始字段
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        message.rawFields.set(key, value);
      }
    }
  }

  /**
   * 解析检验申请消息
   */
  private parseOrderMessage(root: unknown, message: XMLMessage): void {
    if (typeof root !== 'object' || root === null) {
      return;
    }

    const obj = root as Record<string, unknown>;

    // 解析患者信息
    const patientData = this.getObjectValue(obj, [
      'patient',
      'Patient',
      'patientInfo',
      'PatientInfo',
    ]);
    if (patientData) {
      message.patient = this.parsePatient(patientData);
    }

    // 解析医嘱列表
    const ordersData = this.getObjectOrArrayValue(obj, [
      'orders',
      'orderList',
      'OrderList',
      'order',
      'Order',
      'Orders',
    ]);
    if (ordersData) {
      // unwrap one level: Orders.Order -> Order[]
      const unwrapped = this.unwrapContainer(ordersData, 'Order');
      const orderArray = Array.isArray(unwrapped) ? unwrapped : [unwrapped];
      for (const orderData of orderArray) {
        if (typeof orderData === 'object' && orderData !== null) {
          const order = this.parseOrder(orderData);
          if (order) {
            message.orders.push(order);
          }
        }
      }
    }
  }

  /**
   * 解析检验结果消息
   */
  private parseResultMessage(root: unknown, message: XMLMessage): void {
    if (typeof root !== 'object' || root === null) {
      return;
    }

    const obj = root as Record<string, unknown>;

    // 解析患者信息
    const patientData = this.getObjectValue(obj, [
      'patient',
      'Patient',
      'patientInfo',
      'PatientInfo',
    ]);
    if (patientData) {
      message.patient = this.parsePatient(patientData);
    }

    // 解析医嘱信息（可能包含在结果中）
    const orderData = this.getObjectValue(obj, ['order', 'Order', 'orderInfo', 'OrderInfo']);
    if (orderData) {
      const unwrapped = this.unwrapContainer(orderData, 'Order');
      const orderArray = Array.isArray(unwrapped) ? unwrapped : [unwrapped];
      for (const o of orderArray) {
        if (typeof o === 'object' && o !== null) {
          const order = this.parseOrder(o);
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
    ]);
    if (resultsData) {
      const unwrapped = this.unwrapContainer(resultsData, 'Result');
      const resultArray = Array.isArray(unwrapped) ? unwrapped : [unwrapped];
      for (const resultData of resultArray) {
        if (typeof resultData === 'object' && resultData !== null) {
          const result = this.parseResult(resultData);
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
  private parsePatientMessage(root: unknown, message: XMLMessage): void {
    if (typeof root !== 'object' || root === null) {
      return;
    }

    const obj = root as Record<string, unknown>;
    message.patient = this.parsePatient(obj);
  }

  /**
   * 通用解析（当类型未知时）
   */
  private parseGenericMessage(root: unknown, message: XMLMessage): void {
    if (typeof root !== 'object' || root === null) {
      return;
    }

    const obj = root as Record<string, unknown>;

    // 尝试提取患者信息
    const patientData = this.getObjectValue(obj, ['patient', 'Patient', 'patientInfo']);
    if (patientData) {
      message.patient = this.parsePatient(patientData);
    }

    // 尝试提取医嘱
    const ordersData = this.getObjectOrArrayValue(obj, [
      'orders',
      'orderList',
      'order',
      'Order',
      'Orders',
    ]);
    if (ordersData) {
      const unwrapped = this.unwrapContainer(ordersData, 'Order');
      const orderArray = Array.isArray(unwrapped) ? unwrapped : [unwrapped];
      for (const orderData of orderArray) {
        if (typeof orderData === 'object' && orderData !== null) {
          const order = this.parseOrder(orderData);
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
    ]);
    if (resultsData) {
      const unwrapped = this.unwrapContainer(resultsData, 'Result');
      const resultArray = Array.isArray(unwrapped) ? unwrapped : [unwrapped];
      for (const resultData of resultArray) {
        if (typeof resultData === 'object' && resultData !== null) {
          const result = this.parseResult(resultData);
          if (result) {
            message.results.push(result);
          }
        }
      }
    }

    if (message.orders.length === 0 && message.results.length === 0 && !message.patient) {
      message.warnings.push('无法从 XML 中提取标准字段，内容可能使用了非标准标签');
    }
  }

  /**
   * 解析患者信息
   */
  private parsePatient(data: unknown): XMLPatient | undefined {
    if (typeof data !== 'object' || data === null) {
      return undefined;
    }

    const obj = data as Record<string, unknown>;

    return {
      patientId:
        this.getStringValue(obj, ['patientId', 'patientID', 'id', 'PatientID', 'patient_id']) || '',
      patientName:
        this.getStringValue(obj, ['patientName', 'name', 'patient_name', 'Name', 'PatientName']) ||
        '',
      gender: this.getStringValue(obj, ['gender', 'sex', 'Gender', 'Sex']) || '',
      dateOfBirth:
        this.getStringValue(obj, [
          'dateOfBirth',
          'birthDate',
          'birthday',
          'dob',
          'DateOfBirth',
          'BirthDate',
        ]) || '',
      phoneNumber:
        this.getStringValue(obj, ['phoneNumber', 'phone', 'telephone', 'PhoneNumber', 'Mobile']) ||
        '',
      address: this.getStringValue(obj, ['address', 'Address', 'patientAddress']) || '',
    };
  }

  /**
   * 解析医嘱信息
   */
  private parseOrder(data: unknown): XMLOrder | undefined {
    if (typeof data !== 'object' || data === null) {
      return undefined;
    }

    const obj = data as Record<string, unknown>;

    return {
      orderId:
        this.getStringValue(obj, [
          'orderId',
          'orderID',
          'order_id',
          'OrderID',
          'OrderId',
          'accessionNumber',
        ]) || '',
      orderType: this.getStringValue(obj, ['orderType', 'order_type', 'OrderType', 'type']) || '',
      orderCode:
        this.getStringValue(obj, [
          'orderCode',
          'orderCode',
          'order_code',
          'OrderCode',
          'testCode',
          'serviceCode',
        ]) || '',
      orderName:
        this.getStringValue(obj, [
          'orderName',
          'order_name',
          'OrderName',
          'testName',
          'serviceName',
        ]) || '',
      orderDatetime:
        this.getStringValue(obj, [
          'orderDatetime',
          'orderDateTime',
          'order_time',
          'OrderDatetime',
          'orderDate',
        ]) || '',
      orderingProvider:
        this.getStringValue(obj, [
          'orderingProvider',
          'ordering_provider',
          'provider',
          'doctor',
          'Doctor',
          'Physician',
        ]) || '',
      department:
        this.getStringValue(obj, ['department', 'dept', 'Department', 'Dept', 'orderDept']) || '',
      specimenType:
        this.getStringValue(obj, [
          'specimenType',
          'specimen_type',
          'SpecimenType',
          'specimen',
          'SampleType',
        ]) || '',
      priority: this.getStringValue(obj, ['priority', 'Priority', 'urgency', 'urgent']) || '',
    };
  }

  /**
   * 解析检验结果
   */
  private parseResult(data: unknown): XMLResult | undefined {
    if (typeof data !== 'object' || data === null) {
      return undefined;
    }

    const obj = data as Record<string, unknown>;

    return {
      testCode:
        this.getStringValue(obj, [
          'testCode',
          'test_code',
          'TestCode',
          'code',
          'itemCode',
          'ItemCode',
          'observationCode',
        ]) || '',
      testName:
        this.getStringValue(obj, [
          'testName',
          'test_name',
          'TestName',
          'name',
          'itemName',
          'ItemName',
          'observationName',
        ]) || '',
      resultValue:
        this.getStringValue(obj, [
          'resultValue',
          'result_value',
          'ResultValue',
          'value',
          'Result',
          'observationValue',
        ]) || '',
      resultUnit:
        this.getStringValue(obj, [
          'resultUnit',
          'result_unit',
          'ResultUnit',
          'unit',
          'Unit',
          'units',
        ]) || '',
      referenceRange:
        this.getStringValue(obj, [
          'referenceRange',
          'reference_range',
          'ReferenceRange',
          'range',
          'Reference',
          'normalRange',
        ]) || '',
      abnormalFlag:
        this.getStringValue(obj, [
          'abnormalFlag',
          'abnormal_flag',
          'AbnormalFlag',
          'flag',
          'abnormal',
          'Abnormal',
        ]) || '',
      resultDatetime:
        this.getStringValue(obj, [
          'resultDatetime',
          'resultDateTime',
          'result_time',
          'ResultDatetime',
          'observationDateTime',
        ]) || '',
      resultStatus:
        this.getStringValue(obj, ['resultStatus', 'result_status', 'ResultStatus', 'status']) || '',
      performer: this.getStringValue(obj, ['performer', 'Performer', 'operator', 'analyst']) || '',
    };
  }

  /**
   * 将解析后的消息转换为标准字段格式
   */
  private messageToExtractedFields(message: XMLMessage): XMLExtractedFields {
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
   * 安全获取字符串值
   */
  private getStringValue(obj: Record<string, unknown>, keys: string[]): string {
    for (const key of keys) {
      const value = obj[key];
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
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
   * 展开容器对象（如 Orders.Order -> Order 或 Orders.Order[] -> Order[]）
   */
  private unwrapContainer(container: unknown, itemKey: string): unknown | null {
    if (typeof container !== 'object' || container === null) {
      return container;
    }
    const obj = container as Record<string, unknown>;
    // 尝试查找 itemKey 或 itemKey + 's'（如 Order -> Orders）
    const singularKey = itemKey;
    const pluralKey = itemKey + 's';
    if (obj[pluralKey] !== undefined) {
      return obj[pluralKey];
    }
    if (obj[singularKey] !== undefined) {
      return obj[singularKey];
    }
    // 如果找不到，直接返回容器
    return container;
  }
}

/**
 * 创建默认 XML 解析器
 */
export function createXMLParser(options?: XMLParserOptions): XMLParser {
  return new XMLParser(options);
}
