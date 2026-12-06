import { expect, type Locator } from "@playwright/test";

type Rgb = { r: number; g: number; b: number; a: number };

export interface ContrastReading {
  ratio: number;
  fontSize: number;
  fontWeight: number;
  color: string;
  background: string;
}

function composite(front: Rgb, back: Rgb): Rgb {
  const alpha = front.a + back.a * (1 - front.a);
  if (alpha === 0) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  return {
    r: (front.r * front.a + back.r * back.a * (1 - front.a)) / alpha,
    g: (front.g * front.a + back.g * back.a * (1 - front.a)) / alpha,
    b: (front.b * front.a + back.b * back.a * (1 - front.a)) / alpha,
    a: alpha,
  };
}

function channel(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.04045
    ? scaled / 12.92
    : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(color: Rgb): number {
  return (
    0.2126 * channel(color.r) +
    0.7152 * channel(color.g) +
    0.0722 * channel(color.b)
  );
}

export function contrastRatio(foreground: Rgb, background: Rgb): number {
  const front = foreground.a < 1 ? composite(foreground, background) : foreground;
  const lighter = Math.max(luminance(front), luminance(background));
  const darker = Math.min(luminance(front), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

export function minimumContrastRatio(
  fontSize: number,
  fontWeight: number,
): number {
  const large =
    fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
  return large ? 3 : 4.5;
}

/** 文字色と、透明を合成した背後の背景色のコントラスト比を返す */
export async function readContrast(locator: Locator): Promise<ContrastReading> {
  return locator.evaluate((element) => {
    const parse = (value: string) => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) {
        return null;
      }
      const parts = match[1]
        .split(",")
        .map((part) => Number.parseFloat(part.trim()));
      return {
        r: parts[0] ?? 0,
        g: parts[1] ?? 0,
        b: parts[2] ?? 0,
        a: parts[3] ?? 1,
      };
    };
    const over = (
      front: { r: number; g: number; b: number; a: number },
      back: { r: number; g: number; b: number; a: number },
    ) => {
      const alpha = front.a + back.a * (1 - front.a);
      if (alpha === 0) {
        return { r: 0, g: 0, b: 0, a: 0 };
      }
      return {
        r: (front.r * front.a + back.r * back.a * (1 - front.a)) / alpha,
        g: (front.g * front.a + back.g * back.a * (1 - front.a)) / alpha,
        b: (front.b * front.a + back.b * back.a * (1 - front.a)) / alpha,
        a: alpha,
      };
    };
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    const resolve = (value: string) => {
      if (!context) {
        return parse(value);
      }
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = "#000";
      context.fillStyle = value;
      context.fillRect(0, 0, 1, 1);
      const pixel = context.getImageData(0, 0, 1, 1).data;
      return {
        r: pixel[0] ?? 0,
        g: pixel[1] ?? 0,
        b: pixel[2] ?? 0,
        a: (pixel[3] ?? 255) / 255,
      };
    };
    const style = getComputedStyle(element);
    const layers: { r: number; g: number; b: number; a: number }[] = [];
    let node: Element | null = element;
    while (node) {
      const parsed = resolve(getComputedStyle(node).backgroundColor);
      if (parsed && parsed.a > 0) {
        layers.push(parsed);
      }
      if (parsed && parsed.a >= 1) {
        break;
      }
      node = node.parentElement;
    }
    let background = layers.at(-1) ?? { r: 255, g: 255, b: 255, a: 1 };
    for (let index = layers.length - 2; index >= 0; index -= 1) {
      background = over(layers[index], background);
    }
    const color = resolve(style.color) ?? { r: 0, g: 0, b: 0, a: 1 };
    const toHex = (channel: number) =>
      Math.round(channel).toString(16).padStart(2, "0");
    const hex = (rgb: { r: number; g: number; b: number }) =>
      `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
    return {
      ratio: 0,
      fontSize: Number.parseFloat(style.fontSize),
      fontWeight: Number.parseInt(style.fontWeight, 10),
      color: hex(color),
      background: hex(background),
      foreground: color,
      backdrop: background,
    };
  }).then((reading) => ({
    ratio: contrastRatio(reading.foreground, reading.backdrop),
    fontSize: reading.fontSize,
    fontWeight: reading.fontWeight,
    color: reading.color,
    background: reading.background,
  }));
}

export async function expectTextContrast(
  locator: Locator,
  label: string,
): Promise<ContrastReading> {
  const reading = await readContrast(locator);
  const minimum = minimumContrastRatio(reading.fontSize, reading.fontWeight);
  expect(
    reading.ratio,
    `${label}: ${reading.color} on ${reading.background} (${reading.ratio.toFixed(2)} < ${minimum})`,
  ).toBeGreaterThanOrEqual(minimum);
  return reading;
}
