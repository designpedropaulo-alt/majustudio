declare module "node:fs" {
  const fs: {
    readFileSync(path: string, encoding: "utf8"): string;
  };
  export default fs;
}
