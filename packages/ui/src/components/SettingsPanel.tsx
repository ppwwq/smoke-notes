import { WorkspaceSelect } from "./WorkspaceSelect";
import { WebDialog } from "./glass/WebDialog";
import { useEffect, useRef, useState } from "react";
import type { TrashRecord } from "@smoke-notes/core";
import {
  ArchiveRestore,
  Link2,
  Pin,
  Power,
  SlidersHorizontal,
  X,
  ArrowLeft,
  ChevronRight,
  Appearance as Palette,
} from "../icons";
import type { AndroidBridge, AppPlatform, DesktopBridge } from "../types";
import type { UiSkin, WebBackground } from "../useWebBackground";
import { Download, LayoutGrid } from "lucide-react";

interface SettingsPanelProps {
  platform?: AppPlatform;
  bridge?: DesktopBridge;
  androidBridge?: AndroidBridge;
  onExportBackup?: () => Promise<string>;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
  webBackground?: WebBackground;
  onWebBackgroundChange?: (value: WebBackground) => void;
  uiSkin?: UiSkin;
  onUiSkinChange?: (value: UiSkin) => void;
  backgroundNotice?: string;
  reduceTransparency?: boolean;
  systemReduced?: boolean;
  onReduceTransparencyChange?: (value: boolean) => void;
  trash: TrashRecord[];
  onClose: () => void;
  onRestore: (item: TrashRecord) => Promise<void>;
  onPurge: (items: TrashRecord[]) => Promise<void>;
  onOpenPairing: () => void;
  onBackgroundOpacityChange?: (value: number) => void;
  todoBoundaryHour?: 0 | 4;
  onTodoBoundaryChange?: (hour: 0 | 4) => Promise<void>;
  syncMessage?: string;
  plannerConflictCount?: number;
  plannerDuplicateCount?: number;
  onExportPlannerConflicts?: () => void;
}

export function SettingsPanel({
  bridge,
  androidBridge,
  onExportBackup,
  onRegisterBackHandler,
  platform = bridge ? "desktop" : "web",
  webBackground,
  onWebBackgroundChange,
  uiSkin = "classic",
  onUiSkinChange,
  backgroundNotice,
  reduceTransparency,
  systemReduced,
  onReduceTransparencyChange,
  trash,
  onClose,
  onRestore,
  onPurge,
  onOpenPairing,
  onBackgroundOpacityChange,
  todoBoundaryHour = 0,
  onTodoBoundaryChange,
  syncMessage,
  plannerConflictCount = 0,
  plannerDuplicateCount = 0,
  onExportPlannerConflicts,
}: SettingsPanelProps) {
  const [opacity, setOpacity] = useState(0.82);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [launchAtLogin, setLaunchAtLogin] = useState(false);
  const [launchAtLoginBusy, setLaunchAtLoginBusy] = useState(Boolean(bridge));
  const launchAtLoginRequest = useRef(0);
  const [section, setSection] = useState<
    "overview" | "appearance" | "sync" | "trash"
  >("overview");
  const [restoreBusy, setRestoreBusy] = useState(false);
  const restorePending = useRef(false);
  const [restoreError, setRestoreError] = useState("");
  const [confirmation, setConfirmation] = useState<{
    items: TrashRecord[];
    label: string;
  } | null>(null);
  const trashHeading = useRef<HTMLHeadingElement>(null);
  const [boundaryBusy, setBoundaryBusy] = useState(false);
  const [boundaryError, setBoundaryError] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupError, setBackupError] = useState("");
  const web = webBackground !== undefined;

  useEffect(() => {
    if (!onRegisterBackHandler) return;
    onRegisterBackHandler(() => {
      if (confirmation) {
        if (!restorePending.current) setConfirmation(null);
        return true;
      }
      if (section !== "overview") {
        setSection("overview");
        return true;
      }
      return false;
    });
    return () => onRegisterBackHandler(null);
  }, [onRegisterBackHandler, confirmation, section]);

  useEffect(() => {
    if (!bridge) return;
    void bridge.getWindowState().then((state) => {
      setOpacity(state.backgroundOpacity);
      setAlwaysOnTop(state.alwaysOnTop);
    });
  }, [bridge]);

  useEffect(() => {
    const requestId = ++launchAtLoginRequest.current;
    if (!bridge) {
      setLaunchAtLoginBusy(false);
      return;
    }
    setLaunchAtLoginBusy(true);
    void bridge
      .getLaunchAtLogin()
      .then((value) => {
        if (launchAtLoginRequest.current !== requestId) return;
        setLaunchAtLogin(value);
        setLaunchAtLoginBusy(false);
      })
      .catch(() => {
        if (launchAtLoginRequest.current !== requestId) return;
        setLaunchAtLogin(false);
        setLaunchAtLoginBusy(false);
      });
    return () => {
      launchAtLoginRequest.current += 1;
    };
  }, [bridge]);

  return (
    <WebDialog web={web} kind="settings" label="设置与同步" onClose={onClose}>
      <header>
        <div>
          {web && section !== "overview" && (
            <button
              type="button"
              className="settings-back"
              aria-label="返回设置"
              onClick={() => setSection("overview")}
            >
              <ArrowLeft size={16} />
              设置
            </button>
          )}
          <h2 ref={trashHeading} tabIndex={-1}>
            {web
              ? {
                  overview: "设置",
                  appearance: "外观与阅读",
                  sync: "手机与同步",
                  trash: "最近删除",
                }[section]
              : "设置与同步"}
          </h2>
        </div>
        <button type="button" aria-label="关闭设置" onClick={onClose}>
          <X size={18} />
        </button>
      </header>

      {web && section === "overview" && (
        <div className="settings-sections">
          <button
            type="button"
            className="settings-entry"
            onClick={() => setSection("appearance")}
          >
            <Palette size={22} />
            <span>
              <strong>外观与阅读</strong>
              <small>
                {uiSkin === "apple-glass-clear"
                  ? "Apple 纯玻璃"
                  : uiSkin === "apple-glass-light"
                    ? "Apple 浅色玻璃"
                    : webBackground === "paper"
                      ? "经典 · 纸面模式"
                      : webBackground === "glass"
                        ? "经典 · 玻璃模式"
                        : "经典 · 默认模式"}
              </small>
            </span>
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            className="settings-entry"
            onClick={() => setSection("sync")}
          >
            <Link2 size={22} />
            <span>
              <strong>手机与同步</strong>
              <small>连接设备，接续记录</small>
            </span>
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            className="settings-entry"
            onClick={() => {
              setRestoreError("");
              setSection("trash");
            }}
          >
            <ArchiveRestore size={22} />
            <span>
              <strong>最近删除</strong>
              <small>
                {trash.length
                  ? `${trash.length} 项内容可恢复`
                  : "恢复误删的记录"}
              </small>
            </span>
            <ChevronRight size={18} />
          </button>
          {androidBridge && (
            <>
              {androidBridge.pinWidget && (
                <button
                  type="button"
                  className="settings-entry"
                  onClick={() => androidBridge.pinWidget?.()}
                >
                  <LayoutGrid size={22} />
                  <span>
                    <strong>添加桌面小组件</strong>
                    <small>今日安排、月历、快速便签与待办</small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              )}
              {onExportBackup && androidBridge.saveTextFile && (
                <button
                  type="button"
                  className="settings-entry"
                  disabled={backupBusy}
                  onClick={async () => {
                    if (backupBusy) return;
                    setBackupBusy(true);
                    setBackupError("");
                    try {
                      const json = await onExportBackup();
                      const day = new Date().toISOString().slice(0, 10);
                      androidBridge.saveTextFile?.(
                        `Jotday-${day}.json`,
                        "application/json",
                        json,
                      );
                    } catch {
                      setBackupError("导出备份失败，请稍后重试。");
                    } finally {
                      setBackupBusy(false);
                    }
                  }}
                >
                  <Download size={22} />
                  <span>
                    <strong>{backupBusy ? "正在准备备份…" : "导出本机备份"}</strong>
                    <small>保存全部便签、待办与日历为 JSON</small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              )}
              {backupError && <p role="alert">{backupError}</p>}
            </>
          )}
        </div>
      )}
      {webBackground !== undefined && section === "appearance" && (
        <div className="settings-group">
          {onUiSkinChange && (
            <fieldset className="web-background-options ui-skin-options">
              <legend>界面风格</legend>
              {(
                [
                  {
                    value: "classic",
                    title: "经典 Jotday",
                    detail: "暖白与纸面卡片",
                  },
                  {
                    value: "apple-glass-clear",
                    title: "Apple 纯玻璃",
                    detail: "清透无磨砂，高光棱边",
                  },
                  {
                    value: "apple-glass-light",
                    title: "Apple 浅色玻璃",
                    detail: "日间浅色柔光玻璃",
                  },
                ] as const
              ).map(({ value, title, detail }) => (
                <label className="web-background-option" key={value}>
                  <input
                    type="radio"
                    name="ui-skin"
                    value={value}
                    checked={uiSkin === value}
                    onChange={() => onUiSkinChange(value)}
                  />
                  <span
                    className={`background-preview skin-preview-${value}`}
                    aria-hidden="true"
                  />
                  <span>
                    {title}
                    <small>{detail}</small>
                  </span>
                  <span className="background-selected" aria-hidden="true">
                    ✓
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <fieldset className="web-background-options">
            <legend>经典背景</legend>
            {(["default", "paper", "glass"] as const).map((value) => (
              <label className="web-background-option" key={value}>
                <input
                  type="radio"
                  name="web-background"
                  value={value}
                  checked={webBackground === value}
                  onChange={() => {
                    onUiSkinChange?.("classic");
                    onWebBackgroundChange?.(value);
                  }}
                />
                <span
                  className={`background-preview background-preview-${value}`}
                  aria-hidden="true"
                />
                <span>
                  {value === "paper"
                    ? "纸面模式"
                    : value === "glass"
                      ? "玻璃模式"
                      : "默认模式"}
                  <small>
                    {value === "paper"
                      ? "米黄色横线纸"
                      : value === "glass"
                        ? "通透边缘与柔和高光"
                        : "暖白底色与柔和色块"}
                  </small>
                </span>
                <span className="background-selected" aria-hidden="true">
                  ✓
                </span>
              </label>
            ))}
          </fieldset>
          <label className="switch-setting">
            <span>减少透明效果</span>
            <button
              type="button"
              role="switch"
              aria-label="减少透明效果"
              aria-checked={!!reduceTransparency}
              className={reduceTransparency ? "on" : ""}
              onClick={() => onReduceTransparencyChange?.(!reduceTransparency)}
            >
              <span />
            </button>
          </label>
          {systemReduced && <p>已跟随系统使用清晰实底。</p>}
          <p>
            {platform === "desktop"
              ? "应用于桌面界面，设置保存在这台电脑上。"
              : "应用于整个网页界面，记住此浏览器的选择。"}
          </p>
          {backgroundNotice && <p role="status">{backgroundNotice}</p>}
        </div>
      )}

      {onTodoBoundaryChange && (!web || section === "overview") && (
        <details className="planner-disclosure settings-todo-planning">
          <summary>
            每日待办
            <span className="settings-disclosure-value">
              {String(todoBoundaryHour).padStart(2, "0")}:00
            </span>
          </summary>
          <div className="planner-disclosure-body">
            <label>
              换日时间（香港时间）
              <WorkspaceSelect
                label="待办换日时间"
                value={todoBoundaryHour}
                disabled={boundaryBusy}
                onChange={async (next) => {
                  setBoundaryBusy(true);
                  setBoundaryError("");
                  try {
                    await onTodoBoundaryChange(next);
                  } catch {
                    setBoundaryError(
                      "保存失败，原来的换日设置已保留，请重试。",
                    );
                  } finally {
                    setBoundaryBusy(false);
                  }
                }}
                options={[
                  { value: 0, label: "00:00" },
                  { value: 4, label: "04:00" },
                ]}
              />
            </label>
            <p>每次打开会补算日期；电脑不必一直开着。历史记录会保留。</p>
            <p>
              {platform === "desktop"
                ? "退出应用后不会发送通知。"
                : "关闭网页后不会发送通知。"}
            </p>
            {boundaryError && <p role="alert">{boundaryError}</p>}
          </div>
        </details>
      )}

      {web && section === "overview" && (
        <details className="planner-disclosure settings-quick-help">
          <summary>使用帮助</summary>
          <div className="planner-disclosure-body">
            <p>
              <strong>找回记录：</strong>
              在便签页搜索标题、正文或便签本名称，跨便签本找到想继续写的内容。
            </p>
            <p>
              <strong>随手记下：</strong>打开新建就能输入，按 Ctrl / ⌘ + Enter
              保存并继续写。清单便签留在本子里，每日待办按日期安排。
            </p>
            <p>
              <strong>放心离开：</strong>
              编辑器显示保存状态。误删后可立即撤销，也能从「最近删除」恢复。
            </p>
            <p>
              <strong>本机与同步：</strong>
              {platform === "desktop"
                ? "未配对时，记录保存在这台电脑上。"
                : "未配对时仅在当前浏览器保存。清除网站数据会移除本机记录。"}
              跨设备继续使用，请到「手机与同步」配对。
            </p>
          </div>
        </details>
      )}
      {bridge && section === "overview" && (
        <div className="settings-group">
          <h3>
            <SlidersHorizontal size={16} />
            窗口
          </h3>
          <label className="slider-setting">
            <span>
              透明度 <b>{Math.round(opacity * 100)}%</b>
            </span>
            <input
              type="range"
              min="45"
              max="100"
              value={Math.round(opacity * 100)}
              aria-label="窗口透明度"
              onChange={(event) => {
                const value = Number(event.target.value) / 100;
                setOpacity(value);
                onBackgroundOpacityChange?.(value);
                void bridge.setBackgroundOpacity(value);
              }}
            />
          </label>
          <label className="switch-setting">
            <span>
              <Pin size={15} />
              窗口置顶
            </span>
            <button
              type="button"
              role="switch"
              aria-label="窗口置顶"
              aria-checked={alwaysOnTop}
              className={alwaysOnTop ? "on" : ""}
              onClick={() => {
                const value = !alwaysOnTop;
                setAlwaysOnTop(value);
                void bridge.setAlwaysOnTop(value);
              }}
            >
              <span />
            </button>
          </label>
          <label className="switch-setting launch-setting">
            <span>
              <Power size={15} />
              <span className="setting-copy">
                开机时启动
                <small>登录 Windows 后只恢复已打开便签，主页面保持隐藏</small>
              </span>
            </span>
            <button
              type="button"
              role="switch"
              aria-label="开机时启动"
              aria-checked={launchAtLogin}
              className={launchAtLogin ? "on" : ""}
              disabled={launchAtLoginBusy}
              onClick={() => {
                if (launchAtLoginBusy) return;
                const previous = launchAtLogin;
                const requested = !previous;
                const requestId = ++launchAtLoginRequest.current;
                setLaunchAtLogin(requested);
                setLaunchAtLoginBusy(true);
                void bridge
                  .setLaunchAtLogin(requested)
                  .then((value) => {
                    if (launchAtLoginRequest.current !== requestId) return;
                    setLaunchAtLogin(value);
                    setLaunchAtLoginBusy(false);
                  })
                  .catch(() => {
                    if (launchAtLoginRequest.current !== requestId) return;
                    setLaunchAtLogin(previous);
                    setLaunchAtLoginBusy(false);
                  });
              }}
            >
              <span />
            </button>
          </label>
        </div>
      )}

      <div className="settings-group" hidden={web && section !== "sync"}>
        <h3>
          <Link2 size={16} />
          手机同步
        </h3>
        {syncMessage && <p role="status">{syncMessage}</p>}
        {plannerDuplicateCount > 0 && (
          <p role="status">
            发现 {plannerDuplicateCount}{" "}
            项相同来源的导入日程，已保留各设备版本。请在日历核对后删除多余项。
          </p>
        )}
        {plannerConflictCount > 0 && (
          <p role="status">
            日历有 {plannerConflictCount} 条冲突记录，原内容已保留。
            <button type="button" onClick={onExportPlannerConflicts}>
              下载冲突记录
            </button>
          </p>
        )}
        <p>
          {web
            ? "连接设备，让日历与便签在手机与电脑之间接续。"
            : "生成一次性二维码和 6 位码，将手机加入你的私人空间。"}
        </p>
        <button
          type="button"
          className="pairing-action"
          onClick={onOpenPairing}
        >
          {web ? "配对设备" : "连接手机"}
        </button>
      </div>

      <div
        className="settings-group trash-group"
        hidden={web && section !== "trash"}
      >
        {!web && (
          <h3>
            <ArchiveRestore size={16} /> 最近删除
          </h3>
        )}
        {trash.length === 0 ? (
          <p>没有可恢复的内容。</p>
        ) : (
          trash.map((item) => (
            <div className="trash-row" key={`${item.entity}-${item.record.id}`}>
              <small className="trash-kind">
                {
                  { note: "便签", notebook: "便签本", todo: "待办" }[
                    item.entity
                  ]
                }
              </small>
              <span>
                {"name" in item.record
                  ? item.record.name
                  : "title" in item.record
                    ? item.record.title.trim() || "无标题便签"
                    : item.record.text}
              </span>
              <button
                type="button"
                disabled={restoreBusy}
                onClick={async () => {
                  if (restorePending.current) return;
                  restorePending.current = true;
                  setRestoreBusy(true);
                  setRestoreError("");
                  try {
                    await onRestore(item);
                  } catch {
                    setRestoreError("恢复失败，内容仍在最近删除中，请重试。");
                  } finally {
                    restorePending.current = false;
                    setRestoreBusy(false);
                  }
                }}
              >
                恢复
              </button>
              <button
                type="button"
                disabled={restoreBusy}
                onClick={() => {
                  const label =
                    item.entity === "notebook"
                      ? item.record.name
                      : item.entity === "todo"
                        ? item.record.text
                        : item.record.title.trim() || "无标题便签";
                  setConfirmation({
                    items: [item],
                    label: `彻底删除“${label}”`,
                  });
                }}
              >
                彻底删除
              </button>
            </div>
          ))
        )}
        {trash.length > 0 && (
          <button
            className="trash-clear"
            type="button"
            disabled={restoreBusy}
            onClick={() =>
              setConfirmation({
                items: [...trash],
                label: `清空最近删除中的 ${trash.length} 项内容`,
              })
            }
          >
            清空最近删除
          </button>
        )}
        {restoreError && <p role="alert">{restoreError}</p>}
      </div>
      {confirmation && (
        <WebDialog
          web={web}
          kind="actions"
          label={confirmation.label}
          onClose={() => {
            if (!restorePending.current) setConfirmation(null);
          }}
          fallbackFocus={() => trashHeading.current}
        >
          <h3>{confirmation.label}？</h3>
          <p>
            {confirmation.items.some((item) => item.entity === "notebook")
              ? "便签本内的便签也会一并删除。"
              : ""}
            删除后无法恢复。
          </p>
          <button
            type="button"
            disabled={restoreBusy}
            onClick={() => setConfirmation(null)}
          >
            取消
          </button>
          <button
            type="button"
            disabled={restoreBusy}
            onClick={async () => {
              if (restorePending.current) return;
              restorePending.current = true;
              setRestoreBusy(true);
              setRestoreError("");
              try {
                await onPurge(confirmation.items);
              } catch {
                setRestoreError("删除失败，内容可能已变更。请重新检查后再试。");
              } finally {
                restorePending.current = false;
                setRestoreBusy(false);
                setConfirmation(null);
              }
            }}
          >
            确认删除
          </button>
        </WebDialog>
      )}
    </WebDialog>
  );
}
