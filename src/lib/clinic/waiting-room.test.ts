import { describe, expect, it } from "vitest";

import { buildWaitingRoom, countWaiting, describeWait } from "./waiting-room";

const NOW = new Date("2026-06-15T16:00:00Z");

const appt = (over: Partial<Parameters<typeof buildWaitingRoom>[0][number]> = {}) => ({
  id: "a1",
  scheduledFor: "2026-06-15T15:30:00Z",
  durationMinutes: 30,
  status: "confirmed",
  checkedInAt: null as string | null,
  startedAt: null as string | null,
  completedAt: null as string | null,
  ...over,
});

describe("buildWaitingRoom", () => {
  it("sin llegada ni inicio, la cita está por llegar", () => {
    const [row] = buildWaitingRoom([appt()], NOW);
    expect(row.state).toBe("por_llegar");
    expect(row.waitingMinutes).toBeNull();
  });

  it("con llegada queda esperando y cuenta los minutos", () => {
    const [row] = buildWaitingRoom([appt({ checkedInAt: "2026-06-15T15:45:00Z" })], NOW);
    expect(row.state).toBe("esperando");
    expect(row.waitingMinutes).toBe(15);
  });

  it("con inicio de atención pasa a en_consulta aunque siga 'confirmed'", () => {
    const [row] = buildWaitingRoom(
      [appt({ checkedInAt: "2026-06-15T15:45:00Z", startedAt: "2026-06-15T15:55:00Z" })],
      NOW,
    );
    expect(row.state).toBe("en_consulta");
  });

  it("una cita completada no aparece en la cola", () => {
    const [row] = buildWaitingRoom(
      [appt({ status: "completed", completedAt: "2026-06-15T15:50:00Z" })],
      NOW,
    );
    expect(row.state).toBe("atendido");
    expect(row.alert).toBeNull();
  });

  it("marca no_show cuando el paciente no vino", () => {
    const [row] = buildWaitingRoom([appt({ status: "no_show" })], NOW);
    expect(row.state).toBe("no_vino");
  });

  it("avisa espera larga a partir de 30 minutos sentado", () => {
    const [row] = buildWaitingRoom([appt({ checkedInAt: "2026-06-15T15:30:00Z" })], NOW);
    expect(row.waitingMinutes).toBe(30);
    expect(row.alert).toBe("espera_larga");
  });

  it("avisa tardanza si pasó 15 minutos de la hora agendada sin llegar", () => {
    const [row] = buildWaitingRoom([appt({ scheduledFor: "2026-06-15T15:40:00Z" })], NOW);
    expect(row.lateMinutes).toBe(20);
    expect(row.alert).toBe("tarde");
  });

  it("no avisa nada si falta para su hora", () => {
    const [row] = buildWaitingRoom([appt({ scheduledFor: "2026-06-15T16:30:00Z" })], NOW);
    expect(row.lateMinutes).toBe(-30);
    expect(row.alert).toBeNull();
  });

  it("ordena primero en consulta, luego quien más espera", () => {
    const rows = buildWaitingRoom(
      [
        appt({ id: "por-llegar" }),
        appt({ id: "espera-5", checkedInAt: "2026-06-15T15:55:00Z" }),
        appt({ id: "espera-40", checkedInAt: "2026-06-15T15:20:00Z" }),
        appt({ id: "adentro", startedAt: "2026-06-15T15:50:00Z" }),
      ],
      NOW,
    );

    expect(rows.map((row) => row.id)).toEqual(["adentro", "espera-40", "espera-5", "por-llegar"]);
  });

  it("cuenta solo a los que están sentados", () => {
    const rows = buildWaitingRoom(
      [
        appt({ id: "1", checkedInAt: "2026-06-15T15:55:00Z" }),
        appt({ id: "2", checkedInAt: "2026-06-15T15:40:00Z" }),
        appt({ id: "3", startedAt: "2026-06-15T15:50:00Z" }),
        appt({ id: "4" }),
      ],
      NOW,
    );

    expect(countWaiting(rows)).toBe(2);
  });
});

describe("describeWait", () => {
  it("traduce minutos a texto legible", () => {
    expect(describeWait(null)).toBe("—");
    expect(describeWait(0)).toBe("recién llegó");
    expect(describeWait(25)).toBe("25 min");
    expect(describeWait(60)).toBe("1 h");
    expect(describeWait(95)).toBe("1 h 35 min");
  });
});
