<script lang="ts">
  import { FileUp, Download, ShieldCheck, Zap, Copy, Check, LayoutDashboard, Menu, X, ExternalLink, Settings2 } from 'lucide-svelte';
  import { untrack } from 'svelte';
  import { processFile, downloadBatch, generateDummyPdf } from './lib/FileProcessor';
  import { injectFormData } from './auto-fill.js';

  // --- 1. STATE & MEMORY ---
  let name = $state(localStorage.getItem("prd_name") || "");
  let enrollment = $state(localStorage.getItem("prd_enrollment") || "");
  
  // Category State (UG vs PG)
  let category = $state(localStorage.getItem("prd_category") || "UG"); // "UG" or "PG"
  let degree = $state(localStorage.getItem("prd_degree") || "BT"); 
  let branch = $state(localStorage.getItem("prd_branch") || "CS");

  // pgexam
  let pgExam = $state(localStorage.getItem("prd_pgExam") || "GATE");

  // Toggles (Optional Logic)
  let hasDiploma = $state(localStorage.getItem("prd_hasDiploma") === "true");
  let hasImprovement = $state(localStorage.getItem("prd_hasImprovement") === "true");

  let isSidebarOpen = $state(false); 
  let files = $state<Record<string, Blob>>({});
  let processing = $state<Record<string, boolean>>({});
  let copiedState = $state<Record<string, boolean>>({});

  // --- 2. DATA (TnP Excel Rules) ---
  const degreeOptions = {
    "UG": [
      { code: "BT", label: "B.Tech" },
      { code: "BP", label: "B.Pharma" }
    ],
    "PG": [
      { code: "MT", label: "M.Tech / ME" },
      { code: "MCA", label: "MCA" },
      { code: "MBA", label: "MBA" },
      { code: "MSC", label: "M.Sc" }
    ]
  };

  const branchOptions: Record<string, {code: string, label: string}[]> = {
    "BT": [ 
      {code: "CS", label: "Comp. Sci"}, {code: "IT", label: "Info. Tech"},
      {code: "ET", label: "E & TC"}, {code: "EI", label: "E & I"},
      {code: "EE", label: "Electrical"}, {code: "ME", label: "Mechanical"},
      {code: "CE", label: "Civil"}, {code: "IP", label: "Ind. Prod."},
      {code: "BM", label: "Bio-Med"}
    ],
    "BP": [ {code: "PY", label: "Pharma"} ],
    "MT": [ 
      {code: "CS", label: "Comp. Engg"}, {code: "EC", label: "Digital Comm"},
      {code: "CE_SE", label: "Civil Struct"}, {code: "CE_TE", label: "Civil Transpo"},
      {code: "ME_MED", label: "Mech Design"}, {code: "ME_TE", label: "Mech Thermal"},
      {code: "AP_QC", label: "Quantum Comp"}
    ],
    "MCA": [], // No Branch for MCA
    "MBA": [ {code: "HR", label: "HR"}, {code: "MK", label: "Marketing"}, {code: "FI", label: "Finance"} ],
    "MSC": [ {code: "AP", label: "Physics"}, {code: "AC", label: "Chemistry"}, {code: "AM", label: "Maths"} ]
  };

  // --- 3. DERIVED LOGIC ---
  
  // Naming Rule: If MCA, suffix is "_MCA". If BTech CS, suffix is "_BT_CS".
  let courseSuffix = $derived(
    (degree === "MCA") ? `_${degree}` : `_${degree}_${branch}`
  );

  let cleanEnroll = $derived(enrollment.trim().toUpperCase());
  
  // Name Rule: "Atishay_Jain" (Proper Case)
  let cleanName = $derived(
    name.trim().toLowerCase()
    .replace(/\b\w/g, s => s.toUpperCase())
    .replace(/\s+/g, "_")
  );

  // Persistence
  $effect(() => {
    localStorage.setItem("prd_name", name);
    localStorage.setItem("prd_enrollment", enrollment);
    localStorage.setItem("prd_category", category);
    localStorage.setItem("prd_degree", degree);
    localStorage.setItem("prd_branch", branch);
    localStorage.setItem("prd_pgExam", pgExam);
    localStorage.setItem("prd_hasDiploma", String(hasDiploma));
    localStorage.setItem("prd_hasImprovement", String(hasImprovement));
  });

  $effect(() => {
    // Standard SGSITS Format: 0801 + XX + Year...
    // We look at characters at index 4 and 5 (0-based)
    if (cleanEnroll.length >= 6 && cleanEnroll.startsWith("0801")) {
      const detectedCode = cleanEnroll.substring(4, 6); // Extracts "CS", "ME", "CE"
      
      // Check if this code exists in the CURRENT degree options
      const isValidBranch = branchOptions[degree]?.some(b => b.code === detectedCode);
      
      // If valid and different, update it
      if (isValidBranch && branch !== detectedCode) {
        branch = detectedCode;
      }
    }
  });

  $effect(() => {
    // We observe 'cleanEnroll'. When it changes, we check the code.
    if (cleanEnroll.length >= 6 && cleanEnroll.startsWith("0801")) {
      const detectedCode = cleanEnroll.substring(4, 6); // Extracts "CS", "ME"
      const isValid = branchOptions[degree]?.some(b => b.code === detectedCode);
      
      // We use 'untrack' to read 'branch' without creating a dependency loop.
      // This means: "Update branch ONLY when enrollment changes, not when branch changes."
      if (isValid && untrack(() => branch) !== detectedCode) {
        branch = detectedCode;
      }
    }
  });

  // --- 4. DYNAMIC DOCUMENT LIST (The "Smart" Part) ---
  let docSlots = $derived.by(() => {
    const slots = [];

    // --- A. COMMON DOCS (Everyone) ---
    slots.push(
      { id: "10th", label: "10th Marksheet", pattern: `10th_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` },
      { id: "12th", label: "12th Marksheet", pattern: `12th_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` },
      { id: "Aadhaar", label: "Aadhaar Card", pattern: `AadhaarCard_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` },
      { id: "PAN", label: "PAN Card", pattern: `PANCard_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` },
      { id: "Photo", label: "Photograph", pattern: `Photograph_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` },
      { id: "APAAR", label: "APAAR ID", pattern: `APAAR_ID_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` }
    );

    // --- B. OPTIONAL: 12th Improvement ---
    if (hasImprovement) {
      slots.push({ id: "12thImp", label: "12th Improvement", pattern: `12thImprovement_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` });
    }

    // --- C. OPTIONAL: Diploma (Only for Lateral Entry) ---
    if (hasDiploma) {
      slots.push(
        { id: "DipPre", label: "Diploma (Sem 1-5)", pattern: `DiplomaSem01to05_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` },
        { id: "DipFinal", label: "Diploma (Final Sem)", pattern: `DiplomaSem06_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` }
      );
    }

    // --- D. SCORECARD LOGIC ---
    if (category === "UG") {
      slots.push({ 
        id: "Scorecard", 
        label: "JEE Score Card", 
        pattern: `JEEScoreCard_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` 
      });
    } else {
      // NEW: Dynamic PG Scorecard Name (GATE/GPAT/MET)
      slots.push({ 
        id: "Scorecard", 
        label: `${pgExam} Score Card`, 
        pattern: `${pgExam}ScoreCard_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` 
      });
    }

    // --- E. PG SPECIFIC (Graduation Marksheets) ---
    if (category === "PG") {
      slots.push(
        { id: "GradPre", label: "Graduation (Pre-Final)", pattern: `GraduationSem01to07_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` },
        { id: "GradFinal", label: "Graduation (Final)", pattern: `GraduationSem08_${cleanEnroll}_${cleanName}${courseSuffix}.pdf` }
      );
    }

    // --- F. CV & FORM (Name comes AFTER branch) ---
    // Excel Rule: CV01PageFormat_Enroll_Degree_Branch_Name
    const suffixCV = (degree === "MCA") ? `_${degree}` : `_${degree}_${branch}`;
    
    slots.push(
      { id: "CV1", label: "CV (1 Page)", pattern: `CV01PageFormat_${cleanEnroll}${suffixCV}_${cleanName}.pdf` },
      { id: "CV2", label: "CV (2 Pages)", pattern: `CV02PagesFormat_${cleanEnroll}${suffixCV}_${cleanName}.pdf` },
      { id: "PRD", label: "PRD Form", pattern: `PRDForm_${cleanEnroll}${suffixCV}_${cleanName}.pdf` }
    );

    return slots;
  });

  // --- ACTIONS ---
  async function handleDrop(e: DragEvent, docId: string, _pattern: string) {
    e.preventDefault();
    if (!cleanName || !cleanEnroll) {
      alert("⚠️ Identify Protocol Initiated.\n\nPlease enter Name and Enrollment ID first.");
      if(window.innerWidth < 768) isSidebarOpen = true; 
      return;
    }
    const freshPattern = docSlots.find(d => d.id === docId)?.pattern;
    if (!freshPattern) return;

    const file = e.dataTransfer?.files[0];
    if (file) {
      processing[docId] = true;
      try {
        const blob = await processFile(file, freshPattern);
        files[docId] = blob;
      } catch (err: any) { alert(err.message); } 
      finally { processing[docId] = false; }
    }
  }

  function handleFileSelect(e: Event, docId: string, pattern: string) {
    const input = e.target as HTMLInputElement;
    if (input.files?.length) {
      handleDrop({ preventDefault: () => {}, dataTransfer: { files: input.files } } as any, docId, pattern);
    }
  }

  function copyText(text: string, id: string) {
    navigator.clipboard.writeText(text);
    copiedState[id] = true;
    setTimeout(() => copiedState[id] = false, 2000);
  }

  async function handleDummyDownload() {
    if (!cleanEnroll) return alert("Enter Enrollment ID first!");
    const blob = await generateDummyPdf(cleanEnroll, name || "Student");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Dummy_${cleanEnroll}.pdf`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }

  function openCvTemplate() {
    // REPLACE THIS LINK with your actual LaTeX/Canva link
    window.open("https://www.overleaf.com/read/yskxvtvjpsvv#afec1f", "_blank");
  }

  async function triggerDownload() {
    if (Object.keys(files).length === 0) return alert("No files uploaded!");
    const finalFiles: Record<string, Blob> = {};
    docSlots.forEach(slot => {
        if (files[slot.id]) finalFiles[slot.pattern] = files[slot.id];
    });
    await downloadBatch(finalFiles, `PRD_${cleanEnroll}_Docs.zip`);
  }

  async function triggerAutoFill() {
    if (typeof chrome !== "undefined" && chrome.tabs) {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      // Safety check: Only run on docs.google.com/forms
      if (tab.url && tab.url.includes("docs.google.com/forms")) {
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: injectFormData,
          args: [{ name: name, enrollment: enrollment, branch: branch, degree: degree }]
        });
      } else {
        // User-friendly feedback instead of a console crash
        alert("📍 Shadow Ops: Please open the Google Form tab first to use Auto-Fill.");
      }
    } else {
      alert("Extension Mode Required!");
    }
  }
</script>

<div class="flex h-screen bg-[#050b14] text-slate-200 font-mono overflow-hidden selection:bg-cyan-500/30">
  
  <aside class={`
    fixed inset-y-0 left-0 z-40 w-80 bg-[#0a1120] border-r border-slate-800 flex flex-col p-6 shadow-2xl transition-transform duration-300 ease-in-out
    md:relative md:translate-x-0 
    ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
  `}>
    <div class="hidden md:flex mb-4 items-center gap-3">
      <div class="p-2 bg-cyan-500/10 rounded-lg border border-cyan-500/20">
        <ShieldCheck class="w-6 h-6 text-cyan-400" />
      </div>
      <div>
        <h1 class="font-bold text-lg text-white tracking-tight">PRD Auto-Desk</h1>
        <p class="text-[10px] text-slate-500 uppercase tracking-widest">Shadow Ops v2.5</p>
      </div>
    </div>

    <!-- Status Bar at Top -->
    <div class="mb-3 sticky top-0 z-10 bg-[#0a1120] pt-1 pb-2">
      <div class="flex items-center justify-between mb-1">
        <span class="text-[10px] font-bold text-cyan-400 flex items-center gap-1"><LayoutDashboard class="w-3 h-3" /> Ready</span>
        <span class="text-[10px] text-white font-bold">{Object.keys(files).length} / {docSlots.length}</span>
      </div>
      <div class="w-full bg-slate-800 h-1 rounded-full overflow-hidden">
        <div class="bg-cyan-500 h-full transition-all duration-500" style="width: {(Object.keys(files).length / docSlots.length) * 100}%"></div>
      </div>
    </div>

    <div class="space-y-4 flex-1 md:mt-0 mt-16 overflow-y-auto pr-2 pb-32 md:pb-0"> <!-- add pb-32 for sticky footer space -->
      <!-- Identity Section: Low Contrast -->
      <div class="space-y-2 p-3 bg-slate-900/80 rounded-lg border border-slate-800">
        <label class="block space-y-1">
          <span class="text-[9px] uppercase font-semibold text-slate-600 ml-1">Name</span>
          <input bind:value={name} placeholder="e.g. Atishay Jain" class="w-full bg-black/40 border border-slate-800 rounded px-2 py-1.5 text-xs text-cyan-100 focus:border-cyan-500 outline-none" />
        </label>
        <label class="block space-y-1">
          <span class="text-[9px] uppercase font-semibold text-slate-600 ml-1">Enrollment</span>
          <input bind:value={enrollment} placeholder="e.g. 0801ME..." class="w-full bg-black/40 border border-slate-800 rounded px-2 py-1.5 text-xs text-cyan-100 focus:border-cyan-500 outline-none uppercase" />
        </label>
      </div>

      <!-- Course Config -->
      <div class="space-y-3 p-3 bg-slate-900/50 rounded-lg border border-slate-800">
        <div class="flex items-center gap-2 mb-2">
          <Settings2 class="w-3 h-3 text-cyan-400" />
          <p class="text-[10px] text-cyan-400 font-bold uppercase tracking-wider">Course Config</p>
        </div>
        <div class="flex gap-2">
          <button class={`flex-1 py-1 text-xs font-bold rounded border transition-all ${category==='UG' ? 'bg-cyan-600 border-cyan-500 text-white' : 'bg-black/40 border-slate-700 text-slate-500'}`} onclick={() => {category = 'UG'; degree = 'BT';}}>UG</button>
          <button class={`flex-1 py-1 text-xs font-bold rounded border transition-all ${category==='PG' ? 'bg-cyan-600 border-cyan-500 text-white' : 'bg-black/40 border-slate-700 text-slate-500'}`} onclick={() => {category = 'PG'; degree = 'MT';}}>PG</button>
        </div>
        <select bind:value={degree} class="w-full bg-black/40 border border-slate-700 rounded px-2 py-1.5 text-xs text-cyan-100 focus:border-cyan-500 outline-none">
          {#each degreeOptions[category as 'UG' | 'PG'] as d}
            <option value={d.code}>{d.label}</option>
          {/each}
        </select>
        {#if category === "PG"}
          <label class="block space-y-1 pt-2 border-t border-slate-800">
            <span class="text-[10px] uppercase font-bold text-slate-500 ml-1">Entrance Exam</span>
            <select bind:value={pgExam} class="w-full bg-black/40 border border-slate-700 rounded px-2 py-1.5 text-xs text-cyan-100 focus:border-cyan-500 outline-none">
              <option value="GATE">GATE</option>
              <option value="GPAT">GPAT</option>
              <option value="MET">MP-MET</option>
            </select>
          </label>
        {/if}
        {#if degree !== "MCA"}
          <select bind:value={branch} class="w-full bg-black/40 border border-slate-700 rounded px-2 py-1.5 text-xs text-cyan-100 focus:border-cyan-500 outline-none">
            {#if branchOptions[degree]}
              {#each branchOptions[degree] as opt}
                <option value={opt.code}>{opt.code} - {opt.label}</option>
              {/each}
            {:else}
              <option value="NA">Not Applicable</option>
            {/if}
          </select>
        {/if}
        <!-- Compact Toggles Row -->
        <div class="flex gap-2 pt-2 border-t border-slate-800">
          <label class="flex items-center gap-1 cursor-pointer px-2 py-1 rounded-full border border-slate-700 bg-black/30 text-[10px] text-slate-400 select-none transition-all hover:border-cyan-500"
            class:!bg-cyan-600={hasDiploma} class:!text-white={hasDiploma}>
            <input type="checkbox" bind:checked={hasDiploma} class="hidden" />
            <span class="w-3 h-3 inline-block rounded-full border border-cyan-500 bg-black/40 mr-1 flex-shrink-0" style="background:{hasDiploma ? '#06b6d4' : ''}"></span>
            Diploma
          </label>
          <label class="flex items-center gap-1 cursor-pointer px-2 py-1 rounded-full border border-slate-700 bg-black/30 text-[10px] text-slate-400 select-none transition-all hover:border-cyan-500"
            class:!bg-cyan-600={hasImprovement} class:!text-white={hasImprovement}>
            <input type="checkbox" bind:checked={hasImprovement} class="hidden" />
            <span class="w-3 h-3 inline-block rounded-full border border-cyan-500 bg-black/40 mr-1 flex-shrink-0" style="background:{hasImprovement ? '#06b6d4' : ''}"></span>
            12th Improvement
          </label>
        </div>
      </div>
      <!-- Helper Ghost Buttons Row -->
      <div class="flex gap-2">
        <button onclick={handleDummyDownload} class="flex-1 border border-slate-700 text-slate-400 text-[10px] font-bold py-2 rounded flex items-center justify-center gap-1 transition-all bg-transparent hover:bg-slate-800 hover:text-yellow-400">
          <FileUp class="w-3 h-3 text-yellow-400" /> Dummy PDF
        </button>
        <button onclick={openCvTemplate} class="flex-1 border border-slate-700 text-slate-400 text-[10px] font-bold py-2 rounded flex items-center justify-center gap-1 transition-all bg-transparent hover:bg-slate-800 hover:text-cyan-400">
          <ExternalLink class="w-3 h-3 text-cyan-400" /> CV Template
        </button>
      </div>
    </div>

    <!-- Sticky Footer for Main Actions -->
    <div class="sticky bottom-0 left-0 right-0 z-20 bg-[#0a1120] pt-3 pb-4 px-0 border-t border-slate-800 flex flex-col gap-2 shadow-2xl">
      <button onclick={triggerAutoFill} class="w-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-3 rounded-lg shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-2 transition-all">
        <Zap class="w-4 h-4" /> Auto-Fill Page
      </button>
      <button onclick={triggerDownload} class="w-full bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold py-3 rounded-lg shadow-lg shadow-cyan-900/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50" disabled={Object.keys(files).length === 0}>
        <Download class="w-4 h-4" /> Download ZIP
      </button>
    </div>
  </aside>

  <div class="md:hidden fixed top-0 left-0 right-0 h-16 bg-[#0a1120] border-b border-slate-800 flex items-center justify-between px-4 z-50 shadow-lg">
    <div class="flex items-center gap-2">
      <ShieldCheck class="w-6 h-6 text-cyan-400" />
      <span class="font-bold text-white tracking-tight">PRD Auto-Desk</span>
    </div>
    <button onclick={() => isSidebarOpen = !isSidebarOpen} class="p-2 text-slate-400 hover:text-white">
      {#if isSidebarOpen} <X /> {:else} <Menu /> {/if}
    </button>
  </div>

  {#if isSidebarOpen}
    <div class="fixed inset-0 bg-black/50 z-30 md:hidden backdrop-blur-sm" onclick={() => isSidebarOpen = false} role="button" tabindex="0" onkeydown={() => {}}></div>
  {/if}

  <main class="flex-1 overflow-y-auto pt-20 md:pt-8 p-4 md:p-8 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-slate-900 via-[#050b14] to-[#050b14]">
    <div class="max-w-5xl mx-auto">
      <header class="mb-8 md:text-left text-center">
        <h2 class="text-xl md:text-2xl font-bold text-white mb-2">Document Processor</h2>
        <p class="text-slate-500 text-xs md:text-sm">Drag & drop raw files. Only required slots are shown based on your config.</p>
      </header>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pb-20">
        {#each docSlots as doc (doc.id)}
          <div class="group relative bg-[#0f172a]/60 backdrop-blur-md border border-slate-800 rounded-xl p-4 hover:border-cyan-500/40 transition-all hover:bg-[#0f172a]">
            <div class="flex justify-between items-start mb-3">
              <h3 class="font-bold text-slate-200 text-sm truncate" title={doc.label}>{doc.label}</h3>
              {#if files[doc.id]}
                 <span class="text-[10px] font-bold bg-green-500/10 text-green-400 px-2 py-1 rounded border border-green-500/20 flex items-center gap-1"><ShieldCheck class="w-3 h-3" /> VERIFIED</span>
              {/if}
            </div>
            
            <div class="flex items-center gap-2 mb-3">
              <div class="flex-1 bg-black/30 border border-slate-800 rounded px-2 py-1.5 min-w-0">
                <p class="text-[10px] text-slate-400 font-mono truncate select-all" title={doc.pattern}>{doc.pattern}</p>
              </div>
              <button class="p-1.5 rounded hover:bg-slate-700 text-slate-500 hover:text-cyan-400 transition-colors" onclick={() => copyText(doc.pattern, doc.id)}>
                {#if copiedState[doc.id]} <Check class="w-3.5 h-3.5 text-green-400" /> {:else} <Copy class="w-3.5 h-3.5" /> {/if}
              </button>
            </div>

            <div class="relative h-20 border-2 border-dashed border-slate-700/50 rounded-lg flex flex-col items-center justify-center text-slate-500 transition-all group-hover:border-cyan-500/30 group-hover:bg-cyan-500/5 cursor-pointer overflow-hidden"
              role="button" tabindex="0" ondragover={(e) => e.preventDefault()} ondrop={(e) => handleDrop(e, doc.id, doc.pattern)}>
              {#if processing[doc.id]}
                <div class="absolute inset-0 bg-slate-900/90 flex items-center justify-center z-10"><Zap class="w-5 h-5 text-cyan-400 animate-spin" /></div>
              {:else if files[doc.id]}
                <div class="flex flex-col items-center animate-in fade-in zoom-in duration-200">
                  <ShieldCheck class="w-8 h-8 text-green-500 mb-1" />
                  <span class="text-[10px] font-bold text-green-500">READY</span>
                  <button class="text-[9px] text-slate-500 underline hover:text-white mt-1" onclick={() => { delete files[doc.id]; }}>Remove</button>
                </div>
              {:else}
                <FileUp class="w-5 h-5 mb-2 opacity-50 group-hover:text-cyan-400 group-hover:opacity-100 transition-all" />
                <span class="text-[10px] font-medium">Drop File</span>
              {/if}
              <input type="file" class="absolute inset-0 opacity-0 cursor-pointer" onchange={(e) => handleFileSelect(e, doc.id, doc.pattern)} />
            </div>
          </div>
        {/each}
      </div>
    </div>
  </main>
</div>