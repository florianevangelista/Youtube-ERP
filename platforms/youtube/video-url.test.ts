import { describe, expect, it } from "vitest";
import { parseVideoId } from "./video-url";

describe("parseVideoId", () => {
  it.each([
    "https://www.youtube.com/watch?v=9hE5-98ZeCg",
    "https://www.youtube.com/watch?app=desktop&v=9hE5-98ZeCg&t=42s&list=PL123",
    "https://youtu.be/9hE5-98ZeCg?si=abc",
    "https://m.youtube.com/watch?v=9hE5-98ZeCg",
    "https://www.youtube.com/shorts/9hE5-98ZeCg?feature=share",
    "https://www.youtube.com/live/9hE5-98ZeCg",
    "youtube.com/embed/9hE5-98ZeCg",
    "  9hE5-98ZeCg ",
  ])("reads %s", (url) => expect(parseVideoId(url)).toBe("9hE5-98ZeCg"));

  it.each([
    "",
    "https://www.youtube.com/@chaine",
    "https://www.youtube.com/playlist?list=PL123",
    "https://vimeo.com/123456789",
    "https://evil.com/watch?v=9hE5-98ZeCg",
    "https://youtube.com.evil.com/watch?v=9hE5-98ZeCg",
    "https://www.youtube.com/watch?v=trop-court",
  ])("rejects %s", (url) => expect(parseVideoId(url)).toBeNull());
});
