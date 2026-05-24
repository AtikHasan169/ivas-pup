import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = dirname(__dirname);

async function main() {
  try {
    console.log("📦 Starting postinstall script...");

    // Create public dir if it doesn't exist
    const publicDir = join(projectRoot, "public");
    execSync(`mkdir -p ${publicDir}`, { stdio: "inherit", cwd: projectRoot });

    // --- 1. DOWNLOAD & EXTRACT NOPECHA ---
    console.log("🧩 Downloading and extracting NopeCHA extension...");
    const extensionDir = join(publicDir, "nopecha_extension");
    
    // Download the zip, extract it, and remove the zip file to save space
    execSync(`curl -L -o nopecha.zip "https://github.com/NopeCHALLC/nopecha-extension/releases/latest/download/chromium.zip"`, { stdio: "inherit", cwd: projectRoot });
    execSync(`mkdir -p ${extensionDir} && unzip -o nopecha.zip -d ${extensionDir}`, { stdio: "inherit", cwd: projectRoot });
    execSync(`rm nopecha.zip`, { stdio: "inherit", cwd: projectRoot });
    
    console.log("✅ NopeCHA extension prepared in public/nopecha_extension!");

    // --- 2. CHROMIUM ARCHIVE PACKAGING ---
    const chromiumResolvedPath = import.meta.resolve("@sparticuz/chromium");
    const chromiumPath = chromiumResolvedPath.replace(/^file:\/\//, "");
    const chromiumDir = dirname(dirname(dirname(chromiumPath)));
    const binDir = join(chromiumDir, "bin");

    if (!existsSync(binDir)) {
      console.log("⚠️ Chromium bin directory not found, skipping archive creation");
      return;
    }

    const outputPath = join(publicDir, "chromium-pack.tar");

    console.log("📦 Creating chromium tar archive...");
    console.log("   Source:", binDir);
    console.log("   Output:", outputPath);

    execSync(`tar -cf "${outputPath}" -C "${binDir}" .`, {
      stdio: "inherit",
      cwd: projectRoot,
    });

    console.log("✅ Chromium archive created successfully!");
  } catch (error) {
    console.error("❌ Failed to run postinstall script:", error.message);
    process.exit(0); 
  }
}

main();