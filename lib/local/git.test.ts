import { describe, expect, it } from "vitest";
import { languageForPath, parseBitbucketRemote } from "./git";

describe("parseBitbucketRemote", () => {
  it.each([
    ["https://bitbucket.org/acme/api.git", "acme/api", undefined],
    ["https://jane@bitbucket.org/Acme/Web-App", "acme/web-app", "jane"],
    ["https://jane:secret@bitbucket.org/acme/api.git", "acme/api", "jane"],
    ["https://bitbucket.org/acme/koya-api/src/master/", "acme/koya-api", undefined],
    ["git@bitbucket.org:acme/api.git", "acme/api", undefined],
    ["ssh://git@bitbucket.org/acme/api.git", "acme/api", undefined],
  ])("%s", (url, repo, user) => {
    expect(parseBitbucketRemote(url)).toEqual({ repo, user });
  });

  it("ignores other hosts", () => {
    expect(parseBitbucketRemote("git@github.com:acme/api.git")).toBeNull();
  });
});

describe("languageForPath", () => {
  it("maps extensions", () => {
    expect(languageForPath("src/app.tsx")).toBe("TypeScript");
    expect(languageForPath("README.md")).toBeUndefined();
  });
});
