// CAD-AI Protection Suite - Metadata Handler

// Metadata state
const metadataState = {
  /* internal list of metadata fields (updated by UI) */
  fields: [],
  exampleFields: [
    { field: "Titre", value: "CAD-AI-Support" },
    { field: "Date", value: "2024" },
    { field: "Créateur", value: "BenDes-AI" },
    { field: "Droits", value: "CAD-AI-Support.com" },
    { field: "Éditeur", value: "MerBou-AI" },
    { field: "Mots clés", value: "CAD-AI-Support-Logo-AI" },
    { field: "Description", value: "Official-logos-Banners" },
  ],
  svgMetadataNamespace: "https://cad-ai-support.com/ns/metadata/",
  svgMetadataPrefix: "cadai",
};

document.addEventListener("DOMContentLoaded", () => {
  initMetadataUI();
});

function initMetadataUI() {
  // Set up metadata table view
  const metadataTableBtn = document.getElementById("metadataTableBtn");
  const tableViewBtn = document.getElementById("tableViewBtn");
  const jsonViewBtn = document.getElementById("jsonViewBtn");
  const assetGenerationBtn = document.getElementById("assetGenerationBtn");
  const svgPreviewStudioBtn = document.getElementById("svgPreviewStudioBtn");

  const metadataTableView = document.getElementById("metadataTableView");
  const tableView = document.getElementById("tableView");
  const jsonView = document.getElementById("jsonView");
  const assetGenerationView = document.getElementById("assetGenerationView");
  const svgPreviewStudioView = document.getElementById("svgPreviewStudioView");

  if (metadataTableBtn && metadataTableView) {
    metadataTableBtn.addEventListener("click", () => {
      if (tableView) tableView.classList.add("hidden");
      if (jsonView) jsonView.classList.add("hidden");
      if (assetGenerationView) assetGenerationView.classList.add("hidden");
      if (svgPreviewStudioView) svgPreviewStudioView.classList.add("hidden");
      metadataTableView.classList.remove("hidden");

      if (tableViewBtn) tableViewBtn.classList.remove("active");
      if (jsonViewBtn) jsonViewBtn.classList.remove("active");
      if (assetGenerationBtn) assetGenerationBtn.classList.remove("active");
      if (svgPreviewStudioBtn) svgPreviewStudioBtn.classList.remove("active");
      metadataTableBtn.classList.add("active");

      updateMetadataTableView();
    });
  }

  // Update other view buttons to hide metadata view
  const otherButtons = [
    tableViewBtn,
    jsonViewBtn,
    assetGenerationBtn,
    svgPreviewStudioBtn,
  ].filter((btn) => btn);
  otherButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (metadataTableView) metadataTableView.classList.add("hidden");
      if (metadataTableBtn) metadataTableBtn.classList.remove("active");
    });
  });

  // Set up metadata action buttons
  const loadExampleBtn = document.getElementById("loadExampleMetadataBtn");
  if (loadExampleBtn)
    loadExampleBtn.addEventListener("click", loadExampleMetadata);

  const clearBtn = document.getElementById("clearMetadataBtn");
  if (clearBtn) clearBtn.addEventListener("click", clearAllMetadata);

  const addRowBtn = document.getElementById("addMetadataRowBtn");
  if (addRowBtn) addRowBtn.addEventListener("click", addEmptyMetadataRow);

  // Initial render if the table exists
  if (document.querySelector("#metadataTable tbody")) {
    renderMetadataTable();
  } else {
    // console.warn("Metadata table body not found on init."); // Less noisy
  }
}

function updateMetadataTableView() {
  // Get state from main application
  const state = window.getStateForMetadata
    ? window.getStateForMetadata()
    : null;

  if (state?.config?.metadata?.customFields) {
    // Use deep copy to avoid direct mutation issues if customFields is complex later
    try {
      metadataState.fields = JSON.parse(
        JSON.stringify(state.config.metadata.customFields),
      );
    } catch (e) {
      console.error("Failed to deep copy custom fields from main state:", e);
      metadataState.fields = []; // Reset on error
    }
    renderMetadataTable();
  } else {
    // console.warn("Could not sync metadata table view: Main state or customFields missing."); // Less noisy
    metadataState.fields = []; // Ensure fields are empty if sync fails
    renderMetadataTable(); // Render empty table
  }
}

function renderMetadataTable() {
  const tableBody = document.querySelector("#metadataTable tbody");
  if (!tableBody) {
    // console.warn("Metadata table body not found for rendering.");
    return; // Don't proceed if table doesn't exist
  }
  tableBody.innerHTML = ""; // Clear previous rows

  metadataState.fields.forEach((field, index) => {
    const row = tableBody.insertRow(); // Use table API for potentially better performance/structure

    const cellField = row.insertCell();
    const cellValue = row.insertCell();
    const cellAction = row.insertCell();

    const inputField = document.createElement("input");
    inputField.type = "text";
    inputField.className = "metadata-row-input";
    inputField.value = field.field || ""; // Handle null/undefined
    inputField.dataset.index = index;
    inputField.dataset.type = "field";
    inputField.addEventListener("change", updateMetadataField);
    cellField.appendChild(inputField);

    const inputValue = document.createElement("input");
    inputValue.type = "text";
    inputValue.className = "metadata-row-input";
    inputValue.value = field.value || ""; // Handle null/undefined
    inputValue.dataset.index = index;
    inputValue.dataset.type = "value";
    inputValue.addEventListener("change", updateMetadataField);
    cellValue.appendChild(inputValue);

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-metadata-row";
    deleteButton.textContent = "Delete";
    deleteButton.dataset.index = index;
    deleteButton.addEventListener("click", deleteMetadataRow);
    cellAction.appendChild(deleteButton);
  });

  // Update main state after rendering is complete
  syncWithMainState();
}

function updateMetadataField(event) {
  const index = parseInt(event.target.dataset.index);
  const type = event.target.dataset.type;
  const value = event.target.value;

  // Ensure the index is valid
  if (index >= 0 && index < metadataState.fields.length) {
    if (type === "field") {
      metadataState.fields[index].field = value;
    } else if (type === "value") {
      metadataState.fields[index].value = value;
    }
    syncWithMainState(); // Sync changes back to the main application state
  } else {
    console.error(`Invalid index (${index}) for updating metadata field.`);
  }
}

function deleteMetadataRow(event) {
  const index = parseInt(event.target.dataset.index);

  // Ensure index is valid
  if (index >= 0 && index < metadataState.fields.length) {
    metadataState.fields.splice(index, 1);
    renderMetadataTable(); // Re-render the table which also calls syncWithMainState
  } else {
    console.error(`Invalid index (${index}) for deleting metadata row.`);
  }
}

function addEmptyMetadataRow() {
  metadataState.fields.push({ field: "", value: "" });
  renderMetadataTable(); // Re-render the table which also calls syncWithMainState
}

function loadExampleMetadata() {
  // Deep copy example fields to prevent accidental modification of the template
  try {
    metadataState.fields = JSON.parse(
      JSON.stringify(metadataState.exampleFields),
    );
  } catch (e) {
    console.error("Failed to deep copy example fields:", e);
    metadataState.fields = [...metadataState.exampleFields]; // Fallback to shallow copy
  }
  renderMetadataTable(); // Re-render the table which also calls syncWithMainState
}

function clearAllMetadata() {
  metadataState.fields = [];
  renderMetadataTable(); // Re-render the table which also calls syncWithMainState
}

function syncFromMainState(mainMetadataConfig) {
  if (mainMetadataConfig && mainMetadataConfig.customFields) {
    // Deep copy to avoid direct mutation
    try {
      metadataState.fields = JSON.parse(
        JSON.stringify(mainMetadataConfig.customFields),
      );
    } catch (e) {
      console.error("Failed to deep copy custom fields from main state:", e);
      metadataState.fields = []; // Reset on error
    }
    // Don't automatically render here, let the calling function decide (e.g., setActiveView)
  } else {
    // console.warn("Could not sync metadata: Main config or customFields missing."); // Less noisy
    metadataState.fields = []; // Reset if main config is invalid
  }
}

function syncWithMainState() {
  const state = window.getStateForMetadata
    ? window.getStateForMetadata()
    : null;

  if (state?.config?.metadata) {
    // Deep copy to ensure the main state gets a fresh, independent copy
    try {
      // Filter out empty rows before saving to main state
      const validFields = metadataState.fields.filter(
        (f) => f.field || f.value,
      );
      state.config.metadata.customFields = JSON.parse(
        JSON.stringify(validFields),
      );
    } catch (e) {
      console.error("Failed to deep copy metadata fields to main state:", e);
      // Avoid overwriting main state on error? Or sync with potentially problematic data?
      // For safety, let's avoid overwriting on error.
    }
  } else {
    // console.warn("Cannot sync metadata with main state: Main state or config.metadata missing."); // Less noisy
  }
}

/* metadata embedding function specifically for SVG DOM */
function embedSvgMetadata(svgDoc, metadataConfig, fileHash = null) {
  if (
    !svgDoc ||
    !svgDoc.documentElement ||
    svgDoc.documentElement.nodeName === "parsererror"
  ) {
    console.error("Invalid SVG document provided for metadata embedding.");
    return svgDoc; // Return original doc if invalid
  }

  const svgElement = svgDoc.documentElement;
  const svgNS = "http://www.w3.org/2000/svg";
  const rdfNS = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
  const dcNS = "http://purl.org/dc/elements/1.1/";
  const ccNS = "http://creativecommons.org/ns#";
  const customNS = metadataState.svgMetadataNamespace;
  const customPrefix = metadataState.svgMetadataPrefix;
  const appState = window.getStateForMetadata
    ? window.getStateForMetadata()
    : {}; // Get main state
  const metadataId = appState.svgMetadataId || "cadai-metadata"; // Use ID from main state

  // --- Find or Create metadata element ---
  let metadataElement = svgElement.querySelector(`metadata#${metadataId}`); // Try finding by ID first
  if (!metadataElement) {
    metadataElement = svgElement.querySelector("metadata"); // Fallback to generic metadata tag
  }
  let rdfElement;
  let workElement;

  if (metadataElement) {
    // Clear existing relevant children within Work to avoid duplicates IF found
    rdfElement = metadataElement.querySelector(
      `[xmlns\\:rdf="${rdfNS}"]RDF, RDF`,
    ); // Find RDF (might not have namespace prefix)
    if (rdfElement) {
      workElement = rdfElement.querySelector(`Work[rdf\\:about=""], Work`);
      if (workElement) {
        Array.from(workElement.children).forEach((child) => {
          // Remove common standard fields and our custom fields
          if (
            child.namespaceURI === dcNS ||
            child.namespaceURI === ccNS ||
            child.namespaceURI === customNS
          ) {
            child.remove();
          }
        });
      } else {
        // RDF exists, but Work doesn't - create Work
        workElement = svgDoc.createElementNS(rdfNS, "Work");
        workElement.setAttributeNS(rdfNS, "rdf:about", "");
        rdfElement.appendChild(workElement);
      }
    } else {
      // Metadata exists, but RDF doesn't - create RDF and Work
      rdfElement = svgDoc.createElementNS(rdfNS, "RDF");
      workElement = svgDoc.createElementNS(rdfNS, "Work");
      workElement.setAttributeNS(rdfNS, "rdf:about", "");
      rdfElement.appendChild(workElement);
      metadataElement.appendChild(rdfElement); // Append new RDF to existing metadata
    }
    // Ensure metadata has the ID
    metadataElement.setAttribute("id", metadataId);
  } else {
    // --- Create new metadata, RDF, and Work elements ---
    metadataElement = svgDoc.createElementNS(svgNS, "metadata");
    metadataElement.setAttribute("id", metadataId); // Set ID on creation
    rdfElement = svgDoc.createElementNS(rdfNS, "RDF");
    workElement = svgDoc.createElementNS(rdfNS, "Work");
    workElement.setAttributeNS(rdfNS, "rdf:about", "");
    rdfElement.appendChild(workElement);
    metadataElement.appendChild(rdfElement);
    // Add metadata as the first child of the SVG root element if possible
    svgElement.insertBefore(metadataElement, svgElement.firstChild);
  }

  // --- Ensure Namespaces are Defined on RDF element ---
  // Check and add namespaces if missing
  if (!rdfElement.hasAttributeNS("http://www.w3.org/2000/xmlns/", "rdf")) {
    rdfElement.setAttributeNS(
      "http://www.w3.org/2000/xmlns/",
      "xmlns:rdf",
      rdfNS,
    );
  }
  if (
    metadataConfig.creator ||
    metadataConfig.creationDate ||
    metadataConfig.license
  ) {
    if (!rdfElement.hasAttributeNS("http://www.w3.org/2000/xmlns/", "dc")) {
      rdfElement.setAttributeNS(
        "http://www.w3.org/2000/xmlns/",
        "xmlns:dc",
        dcNS,
      );
    }
  }
  if (metadataConfig.license) {
    if (!rdfElement.hasAttributeNS("http://www.w3.org/2000/xmlns/", "cc")) {
      rdfElement.setAttributeNS(
        "http://www.w3.org/2000/xmlns/",
        "xmlns:cc",
        ccNS,
      );
    }
  }
  // Add custom namespace if hash or custom fields exist
  const customFields = metadataConfig.customFields || metadataState.fields;
  if (
    fileHash ||
    (customFields && customFields.some((item) => item.field && item.value))
  ) {
    if (
      !rdfElement.hasAttributeNS("http://www.w3.org/2000/xmlns/", customPrefix)
    ) {
      rdfElement.setAttributeNS(
        "http://www.w3.org/2000/xmlns/",
        `xmlns:${customPrefix}`,
        customNS,
      );
    }
  }

  // --- Add/Update Standard Metadata (Dublin Core, Creative Commons) ---
  if (metadataConfig.creator) {
    const creatorElement = svgDoc.createElementNS(dcNS, "dc:creator"); // Use prefix
    creatorElement.textContent = metadataConfig.creator;
    workElement.appendChild(creatorElement);
  }
  if (metadataConfig.creationDate) {
    const dateElement = svgDoc.createElementNS(dcNS, "dc:date"); // Use prefix
    dateElement.textContent = metadataConfig.creationDate;
    workElement.appendChild(dateElement);
  }
  if (metadataConfig.license) {
    const licenseUrl = getLicenseUrl(metadataConfig.license);
    if (licenseUrl) {
      // Only add if URL exists
      const licenseElement = svgDoc.createElementNS(ccNS, "cc:license"); // Use prefix
      licenseElement.setAttributeNS(rdfNS, "rdf:resource", licenseUrl);
      workElement.appendChild(licenseElement);
    }
    // Always add rights statement for clarity
    const rightsElement = svgDoc.createElementNS(dcNS, "dc:rights"); // Use prefix
    rightsElement.textContent = getLicenseName(metadataConfig.license);
    workElement.appendChild(rightsElement);
  }

  // --- Add/Update File Hash ---
  if (fileHash) {
    const hashElement = svgDoc.createElementNS(
      customNS,
      `${customPrefix}:sha256`,
    );
    hashElement.textContent = fileHash;
    workElement.appendChild(hashElement);
  }

  // --- Add/Update Custom Metadata Fields ---
  if (customFields && customFields.length > 0) {
    customFields.forEach((item) => {
      if (item.field && item.value) {
        // Basic sanitization for XML tag name
        let tagName = item.field.trim().replace(/\s+/g, "-"); // Replace spaces with hyphens
        tagName = tagName.replace(/[^a-zA-Z0-9\-_.]/g, ""); // Allow letters, numbers, -, _, .
        // Ensure it doesn't start with invalid characters (e.g., number, -, .)
        if (!tagName || /^[^a-zA-Z_]/.test(tagName) || /[:.]/.test(tagName)) {
          console.warn(
            `Skipping invalid custom metadata field name: ${item.field}`,
          );
          return; // Skip invalid names
        }
        const customElement = svgDoc.createElementNS(
          customNS,
          `${customPrefix}:${tagName}`,
        );
        customElement.textContent = item.value;
        workElement.appendChild(customElement);
      }
    });
  }

  // Remove RDF if workElement is empty (optional cleanup)
  if (workElement && !workElement.hasChildNodes()) {
    workElement.remove();
    if (rdfElement && !rdfElement.hasChildNodes()) {
      rdfElement.remove();
    }
  }
  // Remove metadata if RDF is empty or removed (optional cleanup)
  // Only remove if it has *no* children (RDF might exist but be empty)
  if (metadataElement && !metadataElement.hasChildNodes()) {
    metadataElement.remove();
  } else {
    // Add comment indicating protection if metadata was added/modified
    // Remove previous comment first
    let existingComment = null;
    for (let node of svgElement.childNodes) {
      if (
        node.nodeType === Node.COMMENT_NODE &&
        node.textContent.includes("Protected by CAD-AI")
      ) {
        existingComment = node;
        break;
      }
    }
    if (existingComment) existingComment.remove();

    const comment = svgDoc.createComment(
      ` Protected by CAD-AI Protection Suite - ${new Date().toISOString()} `,
    );
    // Insert comment before metadata or as first child if metadata was new
    if (metadataElement.parentNode === svgElement) {
      svgElement.insertBefore(comment, metadataElement);
    } else {
      // This case shouldn't happen with the logic above, but as fallback:
      svgElement.insertBefore(comment, svgElement.firstChild);
    }
  }

  return svgDoc;
}

// Helper to get standard license URL
function getLicenseUrl(licenseKey) {
  const urls = {
    "all-rights-reserved": "", // No standard URL, often implied
    "cc-by": "http://creativecommons.org/licenses/by/4.0/",
    "cc-by-sa": "http://creativecommons.org/licenses/by-sa/4.0/",
    "cc-by-nc": "http://creativecommons.org/licenses/by-nc/4.0/",
    "public-domain": "http://creativecommons.org/publicdomain/zero/1.0/",
  };
  return urls[licenseKey] || "";
}

// Helper to get human-readable license name
function getLicenseName(licenseKey) {
  const names = {
    "all-rights-reserved": "All Rights Reserved",
    "cc-by": "Creative Commons Attribution 4.0 International",
    "cc-by-sa": "Creative Commons Attribution-ShareAlike 4.0 International",
    "cc-by-nc": "Creative Commons Attribution-NonCommercial 4.0 International",
    "public-domain": "Public Domain (CC0 1.0 Universal)",
  };
  return names[licenseKey] || licenseKey; // Fallback to key if not found
}

/* Basic placeholder for raster metadata embedding (complex client-side) */
function embedRasterMetadata(imageDataUrl, metadataConfig, fileHash = null) {
  console.warn(
    "Client-side metadata embedding for raster images (PNG, JPG, etc.) is complex and not fully implemented. Metadata might not be saved in the output file.",
  );
  // Concept: Use a library like piexifjs for JPG or parse/rebuild PNG chunks.
  // For demo, just return the original.
  return imageDataUrl;
}

// Export functions for use in main script
window.metadataHandler = {
  getMetadataState: () => metadataState,
  embedSvgMetadata, // Specific function for SVG DOM
  embedRasterMetadata, // Placeholder for raster
  syncFromMainState, // Function to update table from main state
  syncWithMainState, // Function to update main state from table
  updateMetadataTable: renderMetadataTable, // Explicitly export render function
  clearAllMetadata, // Expose clear function for reset
};
