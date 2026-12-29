import fs from "fs";
import path from "path";
import {
  ICodebaseScanner,
  CodebaseScanResult,
} from "../../domain/services/ICodebaseScanner.js";
import { PathResolver } from "./PathResolver.js";

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  ".turbo",
  "coverage",
  ".vscode",
  ".idea",
  "data",
  "__pycache__",
  ".venv",
  "venv",
  "target",
  "bin",
  "obj",
]);

/**
 * Safely scans local project repositories to gather context for AI generation.
 */
export class CodebaseScanner implements ICodebaseScanner {
  private readonly rootWorkspace: string;
  private readonly pathResolver: PathResolver;

  constructor(rootWorkspace: string = "/workspace") {
    this.rootWorkspace = path.resolve(rootWorkspace);
    this.pathResolver = new PathResolver(this.rootWorkspace);
  }

  private resolveSafePath(targetPath: string): string {
    return this.pathResolver.resolve(targetPath);
  }

  private isPathInsideDirectory(baseDir: string, candidate: string): boolean {
    const resolvedBase = path.resolve(baseDir);
    const resolvedCandidate = path.resolve(candidate);
    return (
      resolvedCandidate === resolvedBase ||
      resolvedCandidate.startsWith(resolvedBase + path.sep)
    );
  }

  private walkDirectory(dir: string, maxFiles: number = 300): string[] {
    const results: string[] = [];
    if (!fs.existsSync(dir)) return results;

    const queue: string[] = [dir];

    while (queue.length > 0 && results.length < maxFiles) {
      const currentDir = queue.shift()!;
      try {
        const entries = fs.readdirSync(currentDir, { withFileTypes: true });
        for (const entry of entries) {
          if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith(".")) {
            continue;
          }
          const fullPath = path.join(currentDir, entry.name);
          if (entry.isDirectory()) {
            queue.push(fullPath);
          } else if (entry.isFile()) {
            const relPath = path.relative(dir, fullPath).replace(/\\/g, "/");
            results.push(relPath);
            if (results.length >= maxFiles) break;
          }
        }
      } catch {
        // Skip unreadable directories gracefully.
      }
    }
    return results;
  }

  private detectProjectManifest(dir: string): {
    projectType: string;
    dependencies: Record<string, string>;
  } {
    let dependencies: Record<string, string> = {};
    let projectType = "Generic / Unknown";

    const packageJsonPath = path.join(dir, "package.json");
    if (fs.existsSync(packageJsonPath)) {
      try {
        const content = JSON.parse(
          fs.readFileSync(packageJsonPath, "utf-8"),
        ) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        dependencies = {
          ...(content.dependencies || {}),
          ...(content.devDependencies || {}),
        };
        projectType = "Node.js / TypeScript / Web";
        return { projectType, dependencies };
      } catch {
        // Fall through to other manifest checks.
      }
    }

    if (fs.existsSync(path.join(dir, "pyproject.toml"))) {
      return { projectType: "Python (pyproject.toml)", dependencies };
    }
    if (fs.existsSync(path.join(dir, "requirements.txt"))) {
      return { projectType: "Python (requirements.txt)", dependencies };
    }
    if (fs.existsSync(path.join(dir, "pom.xml"))) {
      return { projectType: "Java / Maven", dependencies };
    }
    if (
      fs.existsSync(path.join(dir, "build.gradle")) ||
      fs.existsSync(path.join(dir, "build.gradle.kts"))
    ) {
      return { projectType: "Java / Kotlin / Gradle", dependencies };
    }
    if (fs.existsSync(path.join(dir, "go.mod"))) {
      return { projectType: "Go", dependencies };
    }
    if (fs.existsSync(path.join(dir, "Cargo.toml"))) {
      return { projectType: "Rust", dependencies };
    }

    return { projectType, dependencies };
  }

  public async scanDirectory(
    relativeOrAbsolutePath: string,
  ): Promise<CodebaseScanResult> {
    const dir = this.resolveSafePath(relativeOrAbsolutePath);
    const files = this.walkDirectory(dir);
    const { projectType, dependencies } = this.detectProjectManifest(dir);

    const depNames = Object.keys(dependencies).slice(0, 15).join(", ");
    const summary = `Found ${files.length} project files. Project type: ${projectType}.${
      depNames ? ` Main dependencies: ${depNames}.` : ""
    }`;

    return {
      rootPath: dir,
      files,
      dependencies,
      projectType,
      summary,
    };
  }

  public async findRelevantFiles(
    relativeOrAbsolutePath: string,
    keywords: string[],
  ): Promise<string[]> {
    const dir = this.resolveSafePath(relativeOrAbsolutePath);
    const files = this.walkDirectory(dir);
    const lowerKeywords = keywords
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k.length > 0);

    if (lowerKeywords.length === 0) {
      return files.slice(0, 10);
    }

    return files.filter((file) => {
      const lowerFile = file.toLowerCase();
      return lowerKeywords.some((k) => lowerFile.includes(k));
    });
  }

  public async readFilesContent(
    rootPath: string,
    filePaths: string[],
  ): Promise<Record<string, string>> {
    const dir = this.resolveSafePath(rootPath);
    const result: Record<string, string> = {};

    for (const relPath of filePaths.slice(0, 10)) {
      const fullPath = path.resolve(dir, relPath);

      // Guard against directory traversal attempts outside the scanned root.
      if (!this.isPathInsideDirectory(dir, fullPath)) {
        continue;
      }

      if (fs.existsSync(fullPath)) {
        try {
          const stats = fs.statSync(fullPath);
          if (!stats.isFile()) continue;

          if (stats.size < 50000) {
            result[relPath] = fs.readFileSync(fullPath, "utf-8");
          } else {
            result[relPath] =
              `[File content truncated - Size ${stats.size} bytes]`;
          }
        } catch {
          result[relPath] = "[Error reading file]";
        }
      }
    }

    return result;
  }
}
