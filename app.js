(() => {
  "use strict";

  const REPO_URL = "https://github.com/sadeeqdahuwa/cloud-link-grabber-ui";
  const ZIP_URL = "https://raw.githubusercontent.com/sadeeqdahuwa/cloud-link-grabber-vercel/main/cloud-grabber.zip";
  const COLAB_URL = "https://colab.research.google.com/";

  const $ = (id) => document.getElementById(id);
  const el = {
    form: $("configForm"),
    url: $("urlInput"),
    filter: $("filterInput"),
    out: $("outInput"),
    outPreview: $("outPreview"),
    outCsvPreview: $("outCsvPreview"),
    stopAt: $("stopAtInput"),
    waitMs: $("waitMsInput"),
    maxScrolls: $("maxScrollsInput"),
    maxNoGrowth: $("maxNoGrowthInput"),
    timeoutMs: $("timeoutMsInput"),
    debug: $("debugInput"),
    error: $("formError"),
    copyCell: $("copyCellBtn"),
    copyCommand: $("copyCommandBtn"),
    copySettings: $("copySettingsBtn"),
    setupCode: $("setupCellCode"),
    commandCode: $("commandCode"),
    settingsCode: $("settingsCode"),
    toast: $("toast"),
    githubLink: $("githubLink"),
    zipLink: $("zipLink"),
    footerRepo: $("footerRepo"),
    tabs: [$("tabSetupCell"), $("tabCommand"), $("tabSettings")],
    panels: [$("panelSetupCell"), $("panelCommand"), $("panelSettings")],
  };

  el.githubLink.href = REPO_URL;
  el.footerRepo.href = REPO_URL;
  el.zipLink.href = ZIP_URL;

  function toast(message, isError = false) {
    el.toast.textContent = message;
    el.toast.classList.toggle("error", isError);
    el.toast.classList.add("show");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => el.toast.classList.remove("show"), 2600);
  }

  function safeBaseName(name) {
    const base = String(name || "links").trim() || "links";
    const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80);
    return cleaned || "links";
  }

  function num(value, fallback, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function settings() {
    return {
      url: el.url.value.trim(),
      filter: el.filter.value,
      out: safeBaseName(el.out.value),
      stopAt: el.stopAt.value.trim(),
      waitMs: num(el.waitMs.value, 1500, 200, 30000),
      maxScrolls: num(el.maxScrolls.value, 800, 1, 5000),
      maxNoGrowth: num(el.maxNoGrowth.value, 10, 1, 100),
      timeoutMs: num(el.timeoutMs.value, 60000, 5000, 180000),
      debug: el.debug.checked,
    };
  }

  function shellQuote(value) {
    return "'" + String(value ?? "").replace(/'/g, "'\\''") + "'";
  }

  function pythonLiteral(value) {
    return JSON.stringify(value, null, 2)
      .replace(/\btrue\b/g, "True")
      .replace(/\bfalse\b/g, "False")
      .replace(/\bnull\b/g, "None");
  }

  function commandFor(s) {
    const parts = [
      "!node grab-links.mjs",
      "--url " + shellQuote(s.url),
      "--out " + shellQuote(s.out),
      "--filter " + shellQuote(s.filter),
      "--max-scrolls " + s.maxScrolls,
      "--max-no-growth " + s.maxNoGrowth,
      "--wait-ms " + s.waitMs,
      "--timeout-ms " + s.timeoutMs,
    ];
    if (s.stopAt) parts.push("--stop-at " + shellQuote(s.stopAt));
    if (s.debug) parts.push("--debug");
    return parts.join(" ");
  }

  function setupCellFor(s) {
    const settingsPy = pythonLiteral(s);
    const lines = [
      "# Cloud Link Grabber — paste this whole cell into a blank Colab notebook.",
      "import json, os, subprocess, time, urllib.request",
      "from pathlib import Path",
      "",
      "SETTINGS = " + settingsPy,
      "",
      "# Download and unzip the grabber files.",
      'ZIP_URL = "' + ZIP_URL + '"',
      'subprocess.run(f\'curl -fL -o /content/cloud-grabber.zip "{ZIP_URL}"\', shell=True, check=True)',
      "import zipfile",
      'with zipfile.ZipFile("/content/cloud-grabber.zip") as z:',
      '    z.extractall("/content/cloud-grabber")',
      "",
      "# Find the folder that contains package.json + server.mjs",
      "CLOUD_DIR = None",
      'for candidate in ["/content/cloud-grabber/cloud", "/content/cloud-grabber"]:',
      '    if os.path.isfile(os.path.join(candidate, "package.json")):',
      "        CLOUD_DIR = candidate",
      "        break",
      "if not CLOUD_DIR:",
      '    for root, dirs, files in os.walk("/content/cloud-grabber"):',
      '        if "package.json" in files and "server.mjs" in files:',
      "            CLOUD_DIR = root",
      "            break",
      "if not CLOUD_DIR:",
      '    raise RuntimeError("Could not find grabber files after unzip. Contents: " + str(os.listdir("/content/cloud-grabber")))',
      "os.chdir(CLOUD_DIR)",
      'print("Working directory:", os.getcwd())',
      "",
      "# Save settings where the Colab UI server reads them.",
      'Path("ui-settings.json").write_text(json.dumps(SETTINGS, indent=2), encoding="utf-8")',
      'print("Saved ui-settings.json")',
      "",
      "# Install Node.js and Playwright browser.",
      'print("Installing Node.js and Playwright...")',
      'subprocess.run("apt-get update -qq", shell=True, check=True)',
      'subprocess.run("apt-get install -y nodejs npm", shell=True, check=True)',
      "",
      "def node_major():",
      "    try:",
      '        return int(subprocess.check_output(["node", "-v"], text=True).strip().lstrip("v").split(".")[0])',
      "    except Exception:",
      "        return 0",
      "",
      'shell_prefix = ""',
      "if node_major() < 20:",
      '    print("System Node is older than 20; installing Node 20 with nvm...")',
      "    subprocess.run(",
      '        "curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash",',
      "        shell=True,",
      "        check=True,",
      "    )",
      "    subprocess.run(",
      "        \"bash -lc 'export NVM_DIR=\\\"$HOME/.nvm\\\"; . \\\"$NVM_DIR/nvm.sh\\\"; nvm install 20; nvm alias default 20'\",",
      "        shell=True,",
      "        check=True,",
      "    )",
      "    node_path = subprocess.check_output(",
      "        \"bash -lc 'export NVM_DIR=\\\"$HOME/.nvm\\\"; . \\\"$NVM_DIR/nvm.sh\\\"; command -v node'\",",
      "        shell=True,",
      "        text=True,",
      "    ).strip()",
      '    os.environ["PATH"] = os.path.dirname(node_path) + os.pathsep + os.environ["PATH"]',
      '    shell_prefix = "export NVM_DIR=\\\"$HOME/.nvm\\\"; . \\\"$NVM_DIR/nvm.sh\\\"; "',
      "",
      'subprocess.run(shell_prefix + "node -v && npm -v && npm install && npx playwright install --with-deps chromium", shell=True, check=True)',
      "",
      "# Start the web UI inside Colab.",
      'print("Starting Cloud Grabber UI...")',
      "PORT = 8787",
      'log_path = Path("cloud_ui_server.log")',
      'log_file = open(log_path, "w", encoding="utf-8")',
      "server = subprocess.Popen(",
      '    ["node", "server.mjs", f"--port={PORT}"],',
      "    stdout=log_file,",
      "    stderr=subprocess.STDOUT,",
      "    cwd=os.getcwd(),",
      ")",
      "",
      "for _ in range(30):",
      "    try:",
      '        urllib.request.urlopen(f"http://127.0.0.1:{PORT}/", timeout=2)',
      "        break",
      "    except Exception:",
      "        time.sleep(1)",
      "else:",
      '    print("Server did not start. Log:")',
      '    print(log_path.read_text(encoding="utf-8", errors="replace"))',
      '    raise RuntimeError("Cloud Grabber UI failed to start")',
      "",
      "try:",
      "    from google.colab.output import eval_js",
      '    public_url = eval_js(f"google.colab.kernel.proxyPort({PORT})")',
      "except Exception:",
      '    public_url = f"http://localhost:{PORT}"',
      "",
      'print("\\nCloud Grabber UI is running:")',
      "print(public_url)",
      'print("\\nOpen that URL in a new tab. Your settings are already loaded.")',
      'print("If Colab asks for sign-in, allow it — this is your own Colab proxy URL.")',
      "print(\"\\nTo stop the server later: !pkill -f 'node server.mjs'\")",
    ];
    return lines.join("\n") + "\n";
  }

  function render() {
    const s = settings();
    el.outPreview.textContent = `${s.out}.txt`;
    el.outCsvPreview.textContent = `${s.out}.csv`;
    el.setupCode.textContent = setupCellFor(s);
    el.commandCode.textContent = commandFor(s);
    el.settingsCode.textContent = JSON.stringify(s, null, 2) + "\n";
  }

  function validate() {
    const s = settings();
    if (!s.url) {
      el.error.textContent = "Add a page/profile URL first.";
      el.url.focus();
      return null;
    }
    if (!/^https?:\/\//i.test(s.url)) {
      el.error.textContent = "The URL must start with http:// or https://.";
      el.url.focus();
      return null;
    }
    el.error.textContent = "";
    return s;
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label} copied`);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      toast(ok ? `${label} copied` : `Could not copy ${label}`, !ok);
    }
  }

  async function copySetup() {
    const s = validate();
    if (!s) return;
    await copyText(setupCellFor(s), "Colab setup cell");
  }

  async function copyCommand() {
    const s = validate();
    if (!s) return;
    await copyText(commandFor(s), "Command");
  }

  async function copySettingsJson() {
    const s = validate();
    if (!s) return;
    await copyText(JSON.stringify(s, null, 2) + "\n", "Settings JSON");
  }

  function activateTab(index) {
    el.tabs.forEach((tab, i) => {
      const active = i === index;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      el.panels[i].hidden = !active;
      el.panels[i].classList.toggle("active", active);
    });
  }

  el.form.addEventListener("input", () => {
    el.error.textContent = "";
    render();
  });
  el.form.addEventListener("submit", (e) => e.preventDefault());

  el.copyCell.addEventListener("click", copySetup);
  el.copyCommand.addEventListener("click", copyCommand);
  el.copySettings.addEventListener("click", copySettingsJson);

  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const target = $(btn.dataset.copyTarget);
      if (target) await copyText(target.textContent, "Code");
    });
  });

  el.tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(index));
    tab.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      const next = e.key === "ArrowRight"
        ? (index + 1) % el.tabs.length
        : (index - 1 + el.tabs.length) % el.tabs.length;
      activateTab(next);
      el.tabs[next].focus();
    });
  });

  activateTab(0);
  render();
})();
