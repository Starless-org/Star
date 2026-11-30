import { describe, expect, it } from "vite-plus/test";
import { summarizeChecks } from "./gh.ts";

describe("summarizeChecks", () => {
  it("los checks ignorados no cuentan, ni como fallo ni como pendiente", () => {
    const rollup = [
      { name: "Check, test, build", status: "COMPLETED", conclusion: "SUCCESS" },
      { context: "Vercel", state: "FAILURE" },
      { name: "Vercel Preview Comments", status: "IN_PROGRESS" },
    ];
    expect(summarizeChecks(rollup)).toBe("failing");
    // Nombre completo: ignorar "vercel" no ignora "Vercel Preview Comments".
    expect(summarizeChecks(rollup, ["vercel"])).toBe("pending");
    expect(summarizeChecks(rollup, ["vercel", "Vercel Preview Comments"])).toBe("passing");
  });

  it("si todo se ignora, no queda ningún check", () => {
    expect(summarizeChecks([{ context: "Vercel", state: "FAILURE" }], ["Vercel"])).toBe("none");
  });

  it("sin checks es none", () => {
    expect(summarizeChecks([])).toBe("none");
  });

  it("todo completo y bien es passing, aunque haya skipped o neutral", () => {
    expect(
      summarizeChecks([
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "SKIPPED" },
        { status: "COMPLETED", conclusion: "NEUTRAL" },
        { state: "SUCCESS" },
      ]),
    ).toBe("passing");
  });

  it("algo corriendo es pending", () => {
    expect(
      summarizeChecks([{ status: "COMPLETED", conclusion: "SUCCESS" }, { status: "IN_PROGRESS" }]),
    ).toBe("pending");
    expect(summarizeChecks([{ state: "PENDING" }])).toBe("pending");
  });

  it("un fallo o un cancelado gana sobre todo lo demás", () => {
    expect(
      summarizeChecks([{ status: "IN_PROGRESS" }, { status: "COMPLETED", conclusion: "FAILURE" }]),
    ).toBe("failing");
    expect(summarizeChecks([{ status: "COMPLETED", conclusion: "CANCELLED" }])).toBe("failing");
    expect(summarizeChecks([{ state: "ERROR" }])).toBe("failing");
  });

  describe("con varios runs del mismo check", () => {
    // Lo que pasó en el PR 42: editar la descripción justo después del push
    // corrió el workflow dos veces y la concurrencia canceló uno.
    const run = (startedAt: string, conclusion?: string, workflowName = "PR title") => ({
      name: "Pull request title",
      workflowName,
      startedAt,
      status: conclusion ? "COMPLETED" : "IN_PROGRESS",
      conclusion,
    });

    it("cuenta sólo el más reciente: un cancelado reemplazado no es un fallo", () => {
      const cancelled = run("2026-11-30T21:51:30Z", "CANCELLED");
      const passed = run("2026-11-30T21:51:34Z", "SUCCESS");
      expect(summarizeChecks([cancelled, passed])).toBe("passing");
      expect(summarizeChecks([passed, cancelled])).toBe("passing");
    });

    it("un fallo reemplazado por uno que corre ahora queda pendiente", () => {
      const failed = run("2026-11-30T21:51:30Z", "FAILURE");
      expect(summarizeChecks([failed, run("2026-11-30T21:52:00Z")])).toBe("pending");
      // En cola todavía no tiene hora de inicio, pero es el más nuevo.
      expect(summarizeChecks([failed, run("0001-01-01T00:00:00Z")])).toBe("pending");
    });

    it("si el más reciente es el cancelado, sigue siendo un fallo", () => {
      const passed = run("2026-11-30T21:51:30Z", "SUCCESS");
      const cancelled = run("2026-11-30T21:51:34Z", "CANCELLED");
      expect(summarizeChecks([passed, cancelled])).toBe("failing");
    });

    it("el mismo nombre en otro workflow es otro check", () => {
      const cancelled = run("2026-11-30T21:51:30Z", "CANCELLED", "CI");
      const passed = run("2026-11-30T21:51:34Z", "SUCCESS");
      expect(summarizeChecks([cancelled, passed])).toBe("failing");
    });
  });
});
