import { describe, expect, it } from "vitest";
import { dateFromName, estimateOptimized, formatDuration } from "@/lib/batch-import";
import { importKey } from "@/lib/import-key";

describe("importação em lote", () => {
  it("lê a data do nome do arquivo", () => {
    expect(dateFromName("IMG_20210303_101010.jpg")).toBe("2021-03-03");
    expect(dateFromName("IMG-20190715-WA0001.jpeg")).toBe("2019-07-15");
    expect(dateFromName("foto 2018-12-25 natal.png")).toBe("2018-12-25");
    expect(dateFromName("PXL_20231001_120000000.jpg")).toBe("2023-10-01");
    expect(dateFromName("DSC01234.JPG")).toBeNull();
    expect(dateFromName("IMG_20211340.jpg")).toBeNull(); // mês 13
    expect(dateFromName("IMG_29990101.jpg")).toBeNull(); // futuro
  });

  it("reconhece duplicado mesmo quando a foto otimizada vira .jpg", () => {
    expect(importKey("IMG_0001.HEIC", "2021-03-03")).toBe(importKey("img_0001.jpg", "2021-03-03"));
    expect(importKey("IMG_0001.jpg", "2021-03-03")).not.toBe(importKey("IMG_0001.jpg", "2021-03-04"));
    expect(importKey("IMG_0001.jpg", null)).toBe("img_0001|");
  });

  it("estima o tamanho otimizado sem prometer milagre", () => {
    const MB = 1024 * 1024;
    expect(estimateOptimized(4 * MB, "image/jpeg")).toBeLessThan(2 * MB);
    expect(estimateOptimized(800 * 1024, "image/jpeg")).toBe(800 * 1024);
    expect(estimateOptimized(4 * MB, "image/heic")).toBe(4 * MB); // HEIC fica original
    expect(estimateOptimized(40 * MB, "video/mp4")).toBe(40 * MB);
  });

  it("fala o tempo como gente", () => {
    expect(formatDuration(30)).toBe("menos de 2 minutos");
    expect(formatDuration(600)).toBe("cerca de 10 minutos");
    expect(formatDuration(3 * 3600)).toBe("cerca de 3 horas");
  });
});
