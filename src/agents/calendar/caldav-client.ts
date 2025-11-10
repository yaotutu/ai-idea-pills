/**
 * CalDAV 客户端管理器
 * 管理与 CalDAV 服务器的连接和操作
 */

import { createDAVClient, DAVClient, DAVCalendar } from 'tsdav';
import ICAL from 'ical.js';
import { config } from '@/core/config.ts';

export interface CalDAVEvent {
  uid: string;
  summary: string;
  startTime: string;
  endTime: string;
}

/**
 * CalDAVManager - CalDAV 客户端管理器（单例）
 */
export class CalDAVManager {
  private static instance: CalDAVManager | null = null;
  private client: DAVClient | null = null;
  private calendar: DAVCalendar | null = null;
  private initialized = false;

  private constructor() {}

  /**
   * 获取单例实例
   */
  static getInstance(): CalDAVManager {
    if (!CalDAVManager.instance) {
      CalDAVManager.instance = new CalDAVManager();
    }
    return CalDAVManager.instance;
  }

  /**
   * 确保已初始化
   */
  private async ensureInitialized(): Promise<void> {
    if (this.initialized) {
      return;
    }

    if (!config.caldavUrl) {
      throw new Error(
        '未配置 CalDAV 服务器。请在 .env 中设置 CALDAV_URL、CALDAV_USERNAME 和 CALDAV_PASSWORD'
      );
    }

    await this.connect();
    this.initialized = true;
  }

  /**
   * 连接到 CalDAV 服务器
   */
  private async connect(): Promise<void> {
    console.log('[CalDAV] 🔗 正在连接服务器...');

    try {
      // 创建 CalDAV 客户端
      this.client = await createDAVClient({
        serverUrl: config.caldavUrl!,
        credentials: {
          username: config.caldavUsername!,
          password: config.caldavPassword!,
        },
        authMethod: 'Basic',
        defaultAccountType: 'caldav',
      });

      // 获取日历列表
      const calendars = await this.client.fetchCalendars();

      if (calendars.length === 0) {
        throw new Error('未找到可用的日历');
      }

      // 使用指定日历或第一个日历
      const calendarName = config.caldavCalendarName;
      if (calendarName) {
        this.calendar = calendars.find(c => c.displayName === calendarName) || calendars[0];
      } else {
        this.calendar = calendars[0];
      }

      console.log(`[CalDAV] ✓ 已连接到日历：${this.calendar.displayName}`);
    } catch (error: any) {
      throw new Error(`CalDAV 连接失败：${error.message}`);
    }
  }

  /**
   * 添加日历事件
   */
  async addEvent(
    summary: string,
    startTime: Date,
    durationMinutes: number = 30,
    reminderMinutes: number = 10,
    description: string = ''
  ): Promise<string> {
    await this.ensureInitialized();

    if (!this.client || !this.calendar) {
      throw new Error('CalDAV 客户端未初始化');
    }

    try {
      // 生成事件 UID
      const eventUid = `${Date.now()}-${Math.random().toString(36).substring(2, 15)}@ai-idea-pills`;

      // 计算结束时间
      const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);

      // 创建 iCalendar 事件
      const vcalendar = new ICAL.Component(['vcalendar', [], []]);
      vcalendar.updatePropertyWithValue('prodid', '-//AI Idea Pills//CalDAV//EN');
      vcalendar.updatePropertyWithValue('version', '2.0');

      const vevent = new ICAL.Component('vevent');
      const event = new ICAL.Event(vevent);

      event.uid = eventUid;
      event.summary = summary;
      event.startDate = ICAL.Time.fromJSDate(startTime, false);
      event.endDate = ICAL.Time.fromJSDate(endTime, false);

      if (description) {
        event.description = description;
      }

      // 添加提醒（VALARM）
      const valarm = new ICAL.Component('valarm');
      valarm.updatePropertyWithValue('action', 'DISPLAY');
      valarm.updatePropertyWithValue('description', summary);
      valarm.updatePropertyWithValue('trigger', ICAL.Duration.fromSeconds(-reminderMinutes * 60));

      vevent.addSubcomponent(valarm);
      vcalendar.addSubcomponent(vevent);

      // 保存到 CalDAV 服务器
      await this.client.createCalendarObject({
        calendar: this.calendar,
        filename: `${eventUid}.ics`,
        iCalString: vcalendar.toString(),
      });

      console.log(`[CalDAV] ✓ 事件已添加：${eventUid}`);
      return eventUid;
    } catch (error: any) {
      throw new Error(`添加事件失败：${error.message}`);
    }
  }

  /**
   * 获取即将到来的事件
   */
  async getUpcomingEvents(daysAhead: number = 7): Promise<CalDAVEvent[]> {
    await this.ensureInitialized();

    if (!this.client || !this.calendar) {
      throw new Error('CalDAV 客户端未初始化');
    }

    try {
      const now = new Date();
      const endDate = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);

      // 获取日历对象
      const calendarObjects = await this.client.fetchCalendarObjects({
        calendar: this.calendar,
        timeRange: {
          start: now.toISOString(),
          end: endDate.toISOString(),
        },
      });

      const events: CalDAVEvent[] = [];

      for (const obj of calendarObjects) {
        try {
          if (!obj.data) continue;

          const jcalData = ICAL.parse(obj.data);
          const vcalendar = new ICAL.Component(jcalData);
          const vevent = vcalendar.getFirstSubcomponent('vevent');

          if (!vevent) continue;

          const event = new ICAL.Event(vevent);

          events.push({
            uid: event.uid,
            summary: event.summary || '无标题',
            startTime: event.startDate.toJSDate().toISOString(),
            endTime: event.endDate.toJSDate().toISOString(),
          });
        } catch (error) {
          console.warn('[CalDAV] ⚠️  解析事件失败:', error);
          continue;
        }
      }

      // 按开始时间排序
      events.sort((a, b) => a.startTime.localeCompare(b.startTime));

      return events;
    } catch (error: any) {
      throw new Error(`查询事件失败：${error.message}`);
    }
  }

  /**
   * 删除事件
   */
  async deleteEvent(eventUid: string): Promise<void> {
    await this.ensureInitialized();

    if (!this.client || !this.calendar) {
      throw new Error('CalDAV 客户端未初始化');
    }

    try {
      // 获取所有事件
      const calendarObjects = await this.client.fetchCalendarObjects({
        calendar: this.calendar,
      });

      // 查找目标事件
      for (const obj of calendarObjects) {
        try {
          if (!obj.data) continue;

          const jcalData = ICAL.parse(obj.data);
          const vcalendar = new ICAL.Component(jcalData);
          const vevent = vcalendar.getFirstSubcomponent('vevent');

          if (!vevent) continue;

          const event = new ICAL.Event(vevent);

          if (event.uid === eventUid) {
            // 删除事件
            await this.client.deleteCalendarObject({
              calendarObject: obj,
            });

            console.log(`[CalDAV] ✓ 已删除事件：${eventUid}`);
            return;
          }
        } catch (error) {
          continue;
        }
      }

      throw new Error(`未找到事件：${eventUid}`);
    } catch (error: any) {
      throw new Error(`删除事件失败：${error.message}`);
    }
  }
}

/**
 * 获取 CalDAV 管理器实例
 */
export function getCalDAVManager(): CalDAVManager {
  return CalDAVManager.getInstance();
}
