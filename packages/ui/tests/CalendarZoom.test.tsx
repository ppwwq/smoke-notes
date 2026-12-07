import { useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CalendarTimeline } from "../src/components/CalendarCanvas";
import { CalendarMonth } from "../src/components/CalendarMonth";
afterEach(cleanup);
function setup() {
  const onCreate = vi.fn(),
    onOpen = vi.fn();
  function Harness() {
    const [height, setHeight] = useState(60);
    return (
      <CalendarTimeline
        dates={["2026-10-24"]}
        today="2026-10-24"
        events={[]}
        onSelect={() => {}}
        onCreate={onCreate}
        onOpen={onOpen}
        hourHeight={height}
        onHourHeightChange={setHeight}
      />
    );
  }
  const host = render(<Harness />);
  fireEvent.click(screen.getByText(/时间轴缩放 ·/, { selector: "summary" }));
  const node = host.container.querySelector<HTMLDivElement>(
    ".calendar-timeline-scroll",
  )!;
  return { node, onCreate, onOpen, ...host };
}
function touch(
  target: Element,
  type: string,
  points: { identifier: number; clientX: number; clientY: number }[],
) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "touches", { value: points });
  fireEvent(target, event);
  return event;
}
const point = (identifier: number, y: number) => ({
  identifier,
  clientX: 100,
  clientY: y,
});
it("pinches proportionally, ignores extra fingers, suppresses accidental creation and resumes after cancellation", async () => {
  const { node, onCreate } = setup();
  const slot = screen.getByRole("button", {
    name: "2026-10-24 09:00 新建日程",
  });
  const cancel = vi.fn();
  slot.addEventListener("touchcancel", cancel);
  expect(touch(slot, "touchstart", [point(1, 200)]).defaultPrevented).toBe(
    false,
  );
  expect(
    touch(node, "touchstart", [point(1, 200), point(2, 300)]).defaultPrevented,
  ).toBe(true);
  expect(cancel).toHaveBeenCalledOnce();
  touch(node, "touchmove", [point(1, 150), point(2, 350), point(3, 900)]);
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "重置时间轴缩放" }),
    ).toHaveTextContent("200%"),
  );
  touch(node, "touchend", [point(1, 150)]);
  fireEvent.click(slot);
  expect(onCreate).not.toHaveBeenCalled();
  touch(node, "touchcancel", []);
  expect(node).not.toHaveAttribute("data-pinching");
  await act(() => new Promise((resolve) => setTimeout(resolve, 510)));
  fireEvent.click(slot);
  expect(onCreate).toHaveBeenCalledWith("2026-10-24", "09:00");
});
it("bounds zoom and leaves ordinary scrolling alone, with a keyboard-operable reset", async () => {
  const { node } = setup();
  const normal = new WheelEvent("wheel", {
    deltaY: -50,
    bubbles: true,
    cancelable: true,
  });
  fireEvent(node, normal);
  expect(normal.defaultPrevented).toBe(false);
  fireEvent.wheel(node, { deltaY: -200, ctrlKey: true, clientY: 250 });
  expect(screen.getByRole("button", { name: "放大时间轴" })).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "重置时间轴缩放" }),
  ).toHaveTextContent("300%");
  fireEvent.wheel(node, { deltaY: 200, ctrlKey: true, clientY: 250 });
  expect(screen.getByRole("button", { name: "缩小时间轴" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "重置时间轴缩放" }));
  expect(
    screen.getByRole("button", { name: "重置时间轴缩放" }),
  ).toHaveTextContent("100%");
  expect(node.style.getPropertyValue("--calendar-hour-height")).toBe("60px");
});

it("tracks a single touch on the month grip and releases elastic overflow without changing months", async () => {
  const onSwipeMonth = vi.fn();
  const day = "2026-10-24";
  function Harness() {
    const [rowExtension, setRowExtension] = useState(10);
    return (
      <CalendarMonth
        from="2026-09-28"
        date={day}
        month="2026-10-01"
        today={day}
        events={[]}
        todos={[]}
        onSelect={() => {}}
        onCreate={() => {}}
        onOpen={() => {}}
        onOpenTodo={() => {}}
        onExpand={() => {}}
        onSwipeMonth={onSwipeMonth}
        todoColor={() => "grey"}
        rowExtension={rowExtension}
        onRowExtensionChange={setRowExtension}
      />
    );
  }
  render(<Harness />);
  const grid = screen.getByRole("group", { name: "月视图" });
  const grip = screen.getByRole("slider", { name: "调整月历高度" });
  const pointer = (type: string, clientY: number, pointerId = 1) =>
    fireEvent(
      grip,
      Object.assign(new Event(type, { bubbles: true }), {
        pointerId,
        clientY,
        button: 0,
        pointerType: "touch",
      }),
    );
  const height = () =>
    grid.style.getPropertyValue("--calendar-month-row-extension");

  touch(grip, "touchstart", [point(1, 400)]);
  pointer("pointerdown", 400);
  pointer("pointermove", 496);
  pointer("pointermove", 620, 2);
  await waitFor(() => expect(height()).toBe("26px"));
  pointer("pointerup", 496);

  const end = new Event("touchend", { bubbles: true });
  Object.defineProperty(end, "changedTouches", {
    value: [{ ...point(1, 400), clientX: 5 }],
  });
  fireEvent(grip, end);
  expect(onSwipeMonth).not.toHaveBeenCalled();
  expect(grip).toHaveAttribute("aria-valuenow", "26");

  pointer("pointerdown", 496);
  pointer("pointermove", 270);
  await waitFor(() => {
    expect(height()).toBe("0px");
    expect(grip.style.getPropertyValue("--calendar-month-pull")).toBe("-12px");
  });
  pointer("pointercancel", 270);
  expect(height()).toBe("26px");
  expect(grip.style.getPropertyValue("--calendar-month-pull")).toBe("");

  pointer("pointerdown", 496);
  pointer("pointerup", 340);
  expect(height()).toBe("0px");
  expect(grip).toHaveAttribute("aria-valuenow", "0");
});
