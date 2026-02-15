export function injectFormData(data) {
  // 0. Security Check
  if (!confirm("⚠️ TnP SECURITY CHECK:\n\nAre you logged in with your TnP REGISTERED Email ID?\n\nClick OK to inject data.")) return;

  // --- 1. KILL SWITCH (Page 16 Protection) ---
  if (document.body.innerText.includes("Unique Code of the Candidate") || 
      document.body.innerText.includes("Process Coordinator's")) {
      alert("🛑 STOP! DO NOT FILL THIS PAGE.\n\nThis is Page 16 (Admin Only). Filling this will get you DEBARRED.");
      return; 
  }

  // --- 2. THE CRASH-PROOF SETTER ---
  const setNativeValue = (element, value) => {
    const lastValue = element.value;
    element.value = value;
    const tracker = element._valueTracker;
    if (tracker) tracker.setValue(lastValue);

    try {
        let proto = Object.getPrototypeOf(element);
        let descriptor = null;
        while (proto && !descriptor) {
            descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
            proto = Object.getPrototypeOf(proto);
        }
        if (descriptor && descriptor.set) {
            descriptor.set.call(element, value);
        }
    } catch (e) { console.warn("Setter failed, relying on events"); }

    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    
    // VISUAL FEEDBACK (Green Glow)
    element.style.transition = "all 0.3s";
    element.style.backgroundColor = "#ecfdf5"; 
    element.style.border = "2px solid #10b981"; 
  };

  // --- 3. FORMATTING HELPERS ---
  const toProperCase = (str) => {
    if (!str) return "";
    return str.toLowerCase().replace(/\b\w/g, s => s.toUpperCase());
  };

  const toUpperCase = (str) => str ? str.toUpperCase() : "";

  // --- 4. DATA PREP ---
  const rawName = (data.name || "").trim();
  const nameParts = rawName.split(/\s+/);
  const firstName = nameParts[0] || "";
  const lastName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : "";
  let middleName = "Na";
  if (nameParts.length > 2) {
    middleName = nameParts.slice(1, -1).join(" ");
  }

  // DEGREE MAPPING (Sidebar Code -> Form Text)
  const degreeMap = {
    "BT": "Bachelor of Technology",
    "BP": "Bachelor of Pharmacy",
    "MT": "Master of Technology",
    "MCA": "Master of Computer Applications",
    "MBA": "Master of Business Administration",
    "MSC": "Master of Science"
  };

  // --- 5. THE SCANNER ---
  const inputs = document.querySelectorAll('input[type="text"], textarea, input[type="email"], input[type="number"], input[type="tel"]');
  let filledCount = 0;

  inputs.forEach(input => {
    if(input.type === 'hidden' || input.type === 'file') return;

    const label = (input.getAttribute('aria-label') || "").toLowerCase();
    const parent = input.closest('[role="listitem"]');
    const parentText = parent ? parent.innerText.toLowerCase() : "";
    const combined = label + " " + parentText;

    // --- MAPPING LOGIC ---

    // 1. ENROLLMENT (Strict: UPPER CASE)
    if (combined.includes("enrollment")) {
        setNativeValue(input, toUpperCase(data.enrollment));
        filledCount++;
    }

    // 2. NAMES (Strict: Proper Case)
    else if (combined.includes("student name")) {
        if (combined.includes("first name")) setNativeValue(input, toProperCase(firstName));
        else if (combined.includes("middle name")) setNativeValue(input, toProperCase(middleName));
        else if (combined.includes("last name")) setNativeValue(input, toProperCase(lastName));
        else if (combined.includes("full name")) setNativeValue(input, toProperCase(rawName));
        else setNativeValue(input, toProperCase(rawName)); 
        filledCount++;
    }

    // 3. BRANCH (Remove "BT_" if needed)
    else if (combined.includes("current discipline") || combined.includes("stream")) {
        let val = data.branch || "";
        // If it's a text box (not a dropdown), clean the BT_ prefix
        if (input.tagName === 'INPUT' && !combined.includes("bt_")) {
             val = val.replace("BT_", "");
        }
        setNativeValue(input, val);
        filledCount++;
    }

    // 4. COURSE / DEGREE (NEW! Uses the Degree selected in Sidebar)
    else if ((combined.includes("current course") || combined.includes("degree")) && data.degree) {
        const fullDegree = degreeMap[data.degree];
        if (fullDegree) {
            setNativeValue(input, fullDegree);
            filledCount++;
        }
    }

    // 5. COUNTRY (NEW! Saves typing "India" 5 times)
    else if (combined.includes("country") && !input.value) {
        setNativeValue(input, "India");
        filledCount++;
    }

    // 6. EMAIL (If field matches but value is empty)
    else if (combined.includes("email") && combined.includes("primary") && !input.value) {
        // We don't have email in data, but if we did, we'd use it here.
    }
  });

  if(filledCount > 0) {
      const toast = document.createElement("div");
      toast.innerText = `⚡ Shadow Ops: ${filledCount} fields filled.`;
      toast.style.cssText = `position: fixed; bottom: 20px; right: 20px; background: #059669; color: white; padding: 12px 24px; border-radius: 8px; z-index: 10000; font-family: sans-serif; font-weight: bold; box-shadow: 0 4px 12px rgba(0,0,0,0.3);`;
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 4000);
  } else {
      console.log("Shadow Ops: No matching data for this page.");
  }
}