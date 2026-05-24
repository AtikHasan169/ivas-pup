/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import path from "path";

// 🚨 FORCES VERCEL TO ALLOW THE BOT UP TO 60 SECONDS FOR CAPTCHAS
export const maxDuration = 60; 

// --- 1. CONFIGURATION ---
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36';

const PROTOCOL = process.env.NODE_ENV === "development" ? "http" : "https";
const DOMAIN = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "localhost:3000";
const CHROMIUM_PACK_URL = `${PROTOCOL}://${DOMAIN}/chromium-pack.tar`;

// --- 2. TELEGRAM NOTIFICATION ---
async function sendTelegramMessage(email: string, status: 'success' | 'failed', detail: string, screenshotBuffer: Buffer | null = null) {
  const token = process.env.TG_BOT_TOKEN;
  const chatId = process.env.TG_CHAT_ID;
  
  if (!token || !chatId) return;

  try {
    const emoji = status === 'success' ? '✅' : '❌';
    const caption = `${emoji} **Login ${status.toUpperCase()}**\n\n📧 **Email:** \`${email}\`\n📝 **Detail:** ${detail}`;

    if (screenshotBuffer) {
        const formData = new FormData();
        formData.append('chat_id', chatId);
        formData.append('caption', caption);
        formData.append('parse_mode', 'Markdown');
        
        const blob = new Blob([screenshotBuffer], { type: 'image/png' });
        formData.append('photo', blob, 'error.png');
        
        await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: 'POST', body: formData });
    } else {
        const formData = new FormData();
        formData.append('chat_id', chatId);
        formData.append('text', caption);
        formData.append('parse_mode', 'Markdown');
        
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', body: formData });
    }
  } catch (err) {
    console.error("Telegram Error:", err);
  }
}

// --- 3. CHROMIUM SETUP ---
let cachedExecutablePath: string | null = null;
let downloadPromise: Promise<string> | null = null;
async function getChromiumPath(): Promise<string> {
  if (cachedExecutablePath) return cachedExecutablePath;
  if (!downloadPromise) {
    const chromium = (await import("@sparticuz/chromium-min")).default;
    downloadPromise = chromium.executablePath(CHROMIUM_PACK_URL)
      .then((path: string) => { cachedExecutablePath = path; return path; })
      .catch((error: any) => { downloadPromise = null; throw error; });
  }
  return downloadPromise;
}

// --- 4. DATABASE ---
let cached = (global as any).mongoose || { conn: null, promise: null };
async function connectDB() {
  if (cached.conn) return cached.conn;
  if (!cached.promise) {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is missing");
    cached.promise = mongoose.connect(process.env.MONGO_URI, { bufferCommands: false }).then((m) => m);
  }
  cached.conn = await cached.promise;
  (global as any).mongoose = cached;
  return cached.conn;
}

const Account = mongoose.models.Account || mongoose.model('Account', new mongoose.Schema({
  email: { type: String, unique: true }, password: String, cookies: Object, status: String, last_updated: Date, error_msg: String
}));

// --- 5. BOT LOGIC (IVASMS SPECIFIC) ---
async function runBot(email: string, password: string) {
  let browser = null;
  let page = null;
  
  try {
    const isVercel = !!process.env.VERCEL_ENV;
    let puppeteer: any;
    
    // Path to the extension folder baked during build time
    const nopechaPath = path.join(process.cwd(), 'public', 'nopecha_extension');
    
    let launchOptions: any = {
      headless: "new", 
      defaultViewport: { width: 1920, height: 1080 },
      args: [
        "--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage",
        "--disable-gpu", "--no-zygote", "--hide-scrollbars", "--disable-web-security",
        "--window-size=1920,1080",
        `--disable-extensions-except=${nopechaPath}`,
        `--load-extension=${nopechaPath}`
      ]
    };

    if (isVercel) {
      const chromium = (await import("@sparticuz/chromium-min")).default;
      puppeteer = await import("puppeteer-core");
      const executablePath = await getChromiumPath();
      launchOptions = { ...launchOptions, executablePath, args: [...launchOptions.args, ...chromium.args] };
    } else {
      puppeteer = await import("puppeteer");
    }

    browser = await puppeteer.launch(launchOptions);
    page = await browser.newPage();

    // Set User Agent
    await page.setUserAgent(USER_AGENT);
    await page.evaluateOnNewDocument(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); });

    console.log("Navigating to IVASMS login...");
    await page.goto("https://www.ivasms.com/login", { waitUntil: 'networkidle2', timeout: 60000 });

    // --- 1. OPENING CAPTCHA WAIT ---
    console.log("Waiting for potential opening CAPTCHA to clear...");
    try {
        await page.waitForSelector('#card-email', { visible: true, timeout: 40000 });
        console.log("✅ Opening CAPTCHA cleared!");
    } catch (e) {
        throw new Error("Timeout: Stuck on opening CAPTCHA or site failed to load");
    }

    // DELAY 1: Human-like pause before form interactions (5-8 seconds)
    await new Promise(r => setTimeout(r, Math.random() * 3000 + 5000));

    // JS Bypass (matching Python logic)
    try {
        await page.evaluate(() => {
            const emailInput = document.querySelector("#card-email") as HTMLInputElement;
            if (emailInput) emailInput.type = "text";
            const form = document.querySelector("form") as HTMLFormElement;
            if (form) form.noValidate = true;
        });
    } catch (err) {
        console.log("JS bypass skipped");
    }

    // --- 2. ENTER CREDENTIALS ---
    console.log("Entering credentials...");
    await page.type('#card-email', email, { delay: 30 });
    await page.type('#card-password', password, { delay: 30 });

    // Click checkbox if it exists
    try {
        const checkbox = await page.$('#card-checkbox');
        if (checkbox) await checkbox.click();
    } catch (e) {}
    
    // --- 3. IN-FORM CAPTCHA CHECK ---
    console.log("Checking for secondary Turnstile CAPTCHA...");
    try {
        const turnstileInput = await page.$('input[name="cf-turnstile-response"]');
        if (turnstileInput) {
            console.log("Secondary Turnstile detected. Waiting for NopeCHA to solve it...");
            
            let isSolved = false;
            for (let i = 0; i < 20; i++) {
                const val = await page.evaluate(() => {
                    const el = document.querySelector('input[name="cf-turnstile-response"]') as HTMLInputElement;
                    return el ? el.value : null;
                });
                
                if (val) {
                    isSolved = true;
                    break;
                }
                await new Promise(r => setTimeout(r, 1000));
            }
            
            if (isSolved) {
                // DELAY 2: Prevent instant clicking after solving
                const waitTime2 = Math.random() * 5000 + 5000;
                console.log(`✅ Secondary CAPTCHA solved! Waiting ${Math.round(waitTime2/1000)}s before clicking login...`);
                await new Promise(r => setTimeout(r, waitTime2));
            } else {
                throw new Error("Secondary CAPTCHA Timeout");
            }
        }
    } catch (e: any) {
        if (e.message.includes("Timeout")) throw e;
    }

    // --- 4. CLICK LOGIN ---
    console.log("Clicking login button...");
    const clicked = await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const target = buttons.find(b => b.innerText.includes('Log in') || b.innerText.includes('Login'));
        if (target) {
            target.click();
            return true;
        }
        return false;
    });

    if (!clicked) {
        const fallback = await page.$('button[type="submit"]');
        if (fallback) await fallback.click();
        else throw new Error("Login button not found");
    }

    // --- 5. SMART RESULT VALIDATION ---
    console.log("Waiting for page response...");
    try {
        // Wait up to 10 seconds for the URL to change away from the login page
        await page.waitForFunction('!window.location.pathname.includes("/login")', { timeout: 10000 });
        console.log(`✅ URL changed! Successfully logged in ${email}`);
    } catch (e) {
        console.log("⚠️ URL did not change. Checking for error messages on screen...");
        const visibleText = await page.evaluate(() => document.body.innerText.toLowerCase());
        
        if (visibleText.includes("security verification failed") || visibleText.includes("cloudflare")) {
            throw new Error("Security verification failed");
        }
        if (visibleText.includes("invalid") || visibleText.includes("incorrect") || visibleText.includes("wrong")) {
            throw new Error("Incorrect Password");
        }
        throw new Error("Unknown login failure");
    }

    // --- 6. EXTRACT COOKIES ---
    const cookies = await page.cookies();
    const cookieObj = cookies.reduce((acc: Record<string, string>, c: {name: string, value: string}) => {
      acc[c.name] = c.value;
      return acc;
    }, {});

    await sendTelegramMessage(email, 'success', `Cookies Captured: ${Object.keys(cookieObj).length}`);
    return { success: true, cookies: cookieObj };

  } catch (e: any) {
    console.error("Bot Error:", e.message);
    
    if(page) {
        try {
            const screenshot = await page.screenshot({ type: 'png' });
            await sendTelegramMessage(email, 'failed', e.message, Buffer.from(screenshot));
        } catch (err) {
            await sendTelegramMessage(email, 'failed', e.message);
        }
    } else {
        await sendTelegramMessage(email, 'failed', e.message);
    }
    
    return { success: false, error: e.message };
  } finally {
    if(browser) await browser.close();
  }
}

// --- 7. ROUTES ---
export async function GET(req: NextRequest) {
  const key = req.headers.get('x-api-key');
  if (key !== process.env.COOKIE_API_KEY) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  const accounts = await Account.find({}).sort({ last_updated: -1 });
  return NextResponse.json(accounts);
}

export async function POST(req: NextRequest) {
  const key = req.headers.get('x-api-key');
  const body = await req.json();
  const isValid = key === process.env.NEXT_PUBLIC_API_KEY || key === process.env.COOKIE_API_KEY;
  if (!isValid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  
  await connectDB();
  const { email, password } = body;
  let pass = password;
  if (!pass) {
    const exist = await Account.findOne({ email });
    if (exist) pass = exist.password;
  }
  if (!pass) return NextResponse.json({ error: "Password required" }, { status: 400 });
  
  const res = await runBot(email, pass);
  
  let status = 'valid';
  if (!res.success) {
      if (res.error === "Account Suspended") status = 'suspended';
      else if (res.error === "Account Not Approved") status = 'not_approved';
      else if (res.error === "Incorrect Password") status = 'wrong_pass';
      else status = 'error';
  }

  await Account.findOneAndUpdate({ email }, {
    email, password: pass, last_updated: new Date(),
    status: status, 
    cookies: res.success ? res.cookies : {},
    error_msg: res.success ? null : res.error
  }, { upsert: true });

  if (res.success) return NextResponse.json({ success: true, count: Object.keys(res.cookies || {}).length });
  else return NextResponse.json({ error: res.error }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const key = req.headers.get('x-api-key');
  if (key !== process.env.COOKIE_API_KEY) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  const { searchParams } = new URL(req.url);
  const email = searchParams.get('email');
  if (email) await Account.deleteOne({ email });
  return NextResponse.json({ success: true });
}
