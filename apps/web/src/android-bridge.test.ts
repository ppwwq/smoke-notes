import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SmokeNotesDatabase } from "@smoke-notes/core";
import {
  buildAndroidBackupJson,
  getAndroidBridge,
  migrateAndroidLegacyData,
} from "./android-bridge";

describe("android bridge & v0.2.0 SQLite migration", () => {
  let db: SmokeNotesDatabase;

  beforeEach(() => {
    db = new SmokeNotesDatabase(`android-bridge-${crypto.randomUUID()}`);
    localStorage.clear();
  });

  afterEach(async () => {
    delete window.JotdayAndroid;
    localStorage.clear();
    await db.delete();
  });

  it("returns undefined outside Android WebView", () => {
    expect(getAndroidBridge()).toBeUndefined();
  });

  it("migrates legacy SQLite records, pending operations, planner sync state and conflicts", async () => {
    const markLegacyMigrated = vi.fn();
    const setSession = vi.fn(async () => {});
    const workspaceId = "11111111-1111-4111-8111-111111111111";
    const payload = {
      workspaceId,
      paired: true,
      session: {
        access_token: "token-a",
        refresh_token: "token-r",
      },
      notebooks: [
        {
          id: "nb-1",
          workspace_id: workspaceId,
          name: "旧便签本",
          rank: 1024,
          version: 2,
          updated_at: "2026-11-20T00:00:00.000Z",
          deleted_at: null,
        },
      ],
      notes: [
        {
          id: "note-1",
          notebook_id: "nb-1",
          title: "离线修改过的便签",
          body: "Hello Jotday",
          content_json: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Hello Jotday" }],
              },
            ],
          },
          color: "violet",
          kind: "note",
          rank: 1024,
          version: 0,
          updated_at: "2026-11-20T01:00:00.000Z",
          deleted_at: null,
          conflict_of: null,
        },
      ],
      todos: [
        {
          id: "todo-1",
          workspace_id: workspaceId,
          text: "每日阅读",
          completed: true,
          rank: 1024,
          version: 1,
          updated_at: "2026-11-20T02:00:00.000Z",
          deleted_at: null,
          planning: {
            version: 1,
            kind: "task",
            date: "2026-11-22",
            notes: "",
            status: "completed",
            completedAt: "2026-11-20T02:00:00.000Z",
          },
        },
      ],
      events: [
        {
          id: "evt-1",
          title: "团队例会",
          start: "2026-11-22T09:00",
          end: "2026-11-22T10:00",
          allDay: false,
          color: "purple",
          notes: "",
          location: "会议室",
          url: "",
          exceptions: {},
          deletedAt: null,
          updatedAt: "2026-11-20T02:00:00.000Z",
        },
      ],
      types: [
        {
          id: "type-1",
          workspaceId,
          name: "工作",
          color: "violet",
        },
      ],
      links: [
        {
          id: `${workspaceId}:todo-1`,
          workspaceId,
          todoId: "todo-1",
          typeId: "type-1",
          time: "08:30",
        },
      ],
      plannerStates: {
        event: [
          {
            id: "evt-1",
            version: 3,
            snapshot: { id: "evt-1", title: "团队例会" },
          },
        ],
      },
      conflicts: [
        {
          id: "conf-1",
          kind: "event",
          recordId: "evt-1",
          local: { title: "本地版本" },
          remote: { title: "云端版本" },
          createdAt: "2026-11-20T03:00:00.000Z",
        },
        {
          id: "conf-note",
          kind: "note",
          recordId: "note-1",
          local: { title: "便签冲突" },
          remote: { title: "云端" },
          createdAt: "2026-11-20T03:00:00.000Z",
        },
      ],
      workspaceStates: {
        note: [
          {
            id: "note-1",
            version: 0,
            operation: { id: "op-note-1", baseVersion: 0 },
          },
        ],
      },
    };

    window.JotdayAndroid = {
      consumeLegacyMigration: () => JSON.stringify(payload),
      markLegacyMigrated,
    };

    const migrated = await migrateAndroidLegacyData(
      db,
      { client: { auth: { setSession } } } as never,
      "device-1",
    );

    expect(migrated).toBe(true);
    expect(markLegacyMigrated).toHaveBeenCalledOnce();
    expect(setSession).toHaveBeenCalledWith({
      access_token: "token-a",
      refresh_token: "token-r",
    });
    expect(localStorage.getItem("smoke-notes:workspace-id")).toBe(workspaceId);
    expect(localStorage.getItem("smoke-notes:local-only")).toBeNull();

    expect((await db.notebooks.get("nb-1"))?.name).toBe("旧便签本");
    const migratedNote = await db.notes.get("note-1");
    expect(migratedNote?.color).toBe("violet");
    expect(migratedNote?.version).toBe(1);
    const ops = await db.operations.toArray();
    expect(ops).toHaveLength(1);
    expect(ops[0].id).toBe("op-note-1");
    expect(ops[0].baseVersion).toBe(0);

    expect((await db.todos.get("todo-1"))?.completed).toBe(true);
    expect((await db.calendarEvents.get("evt-1"))?.workspaceId).toBe(
      workspaceId,
    );
    expect((await db.plannerSync.get(`${workspaceId}:event:evt-1`))?.version).toBe(
      3,
    );
    expect(await db.plannerConflicts.toArray()).toHaveLength(1);

    const backup = JSON.parse(await buildAndroidBackupJson(db, workspaceId));
    expect(backup.format).toBe("jotday-android-backup");
    expect(backup.note).toHaveLength(1);
    expect(backup.event).toHaveLength(1);
  });
});
