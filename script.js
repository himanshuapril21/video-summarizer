// for subtitle



const APP_ID = "video_summarizer";
// ==========  AUTH: Extract & Store JWT from URL ==========
const urlParams = new URLSearchParams(window.location.search);
const urlToken = urlParams.get("token");
if (urlToken) {
  localStorage.setItem("token", urlToken);
  window.history.replaceState({}, document.title, window.location.pathname); // Clean URL
}

// For token validation and user verification...
const UNIFIED_API_ENDPOINT = 'https://hwdwkh4ak5.execute-api.ap-south-1.amazonaws.com/dev/';
const MAX_RETRY_ATTEMPTS = 3;
let retryCount = 0;
// Check subscription status on page load
document.addEventListener('DOMContentLoaded', async function () {
  // Check URL parameters first
  const urlParams = new URLSearchParams(window.location.search);
  const storedEmail = localStorage.getItem("useremail");
  if (!storedEmail) {
    console.log("storedEmail is Empty");
  }
  else if (storedEmail === 'undefined') {
    let urlEmail = urlParams.get('email');
    if (urlEmail) {
      localStorage.setItem("useremail", urlEmail);
      // Optional: Clean URL without reloading
      if (window.history.replaceState) {
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    }
  }
  console.log("Page loaded - useremail:", storedEmail);
  // Redirect to login page if no token is found
  let token = localStorage.getItem("token");
  if (!token || token.trim() === "") {
    alert("Unauthorized access. Redirecting...");
    window.location.href = "http://bellblaze-dev.s3-website.ap-south-1.amazonaws.com";
    return;
  }

  // Clean token
  token = cleanToken(token);

  // Decode the token to get user info
  // Remove URL parameters if present (like ?token=)
  if (token.includes('?token=')) {
    token = token.split('?token=')[1];
  }

  // Split the token into parts
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid JWT format');
  }

  // Base64Url decode with padding support
  const base64Url = parts[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const paddedBase64 = base64.padEnd(base64.length + (4 - base64.length % 4) % 4, '=');

  if (storedEmail === 'undefined' && urlEmail) {
    // Fallback: If email was lost, restore from URL value
    localStorage.setItem('useremail', urlEmail);
  }

  // Decode and parse
  const decodedPayload = JSON.parse(atob(paddedBase64));

  console.log('Decoded Payload:', decodedPayload);
  try {
    const username = decodedPayload.name;
    const useremail = decodedPayload.email;
    const provider_user_id = decodedPayload.sub;

    // Set default username if it's undefined or 'undefined'
    if (username === 'undefined') {
      username = 'User'; // Default value
    }
    // Always store the values after validation
    localStorage.setItem("username", username || 'User');
    if (useremail && (localStorage.getItem('useremail') || !localStorage.getItem('useremail'))) {
      localStorage.setItem('useremail', useremail);
      console.log("Successfully updated useremail:", useremail)
    }
    localStorage.setItem("provider_user_id", provider_user_id);

    console.log(username);
    console.log(useremail);
    console.log(provider_user_id);

    // Verify user against database
    const isValidUser = await verifyUserWithDatabaseWithRetry();

    if (!isValidUser) {
      alert("User not authorized. Redirecting...");
      window.location.href = "http://bellblaze-dev.s3-website.ap-south-1.amazonaws.com";
      return;
    }
    displayUserName();
    checkSubscriptionStatus();
  } catch (error) {
    console.error('Error during authentication:', error);
    window.location.href = "http://bellblaze-dev.s3-website.ap-south-1.amazonaws.com";
  }
});

function cleanToken(token) {
  // Remove any URL parameters that might be attached to the token
  return token.split('?')[0].split('&')[0].trim();
}

async function verifyUserWithDatabaseWithRetry() {
  while (retryCount < MAX_RETRY_ATTEMPTS) {
    try {
      const result = await verifyUserWithDatabase();
      if (result) {
        return true;
      }

      retryCount++;
      if (retryCount < MAX_RETRY_ATTEMPTS) {
        console.log(`Verification failed. Retrying (${retryCount})...`);
        await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 seconds before retry
      }
    } catch (error) {
      console.error(`Attempt ${retryCount + 1} failed:`, error);
      retryCount++;
      if (retryCount >= MAX_RETRY_ATTEMPTS) {
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
  return false;
}

function displayUserName() {
  const username = localStorage.getItem("username");
  if (username) {
    // Create a container for user info in the top-right corner
    let userContainer = document.getElementById('user-info');
    if (!userContainer) {
      userContainer = document.createElement('div');
      userContainer.id = 'user-info';
      // userContainer.className = 'user-info-container';
      document.body.appendChild(userContainer);
    }

    // Actually display the username
    userContainer.innerHTML = `
                    <div class="user-display">
                         <span class="user-name">${username}</span>
                     </div>
                `;
  }
}

async function verifyUserWithDatabase() {
  const useremail = localStorage.getItem("useremail");
  console.log("verify user with useremail:", useremail);
  const provider_user_id = localStorage.getItem("provider_user_id");
  try {
    // Prepare the request payload
    const payload = {
      action: "verifyUser"
    };
    // Only add email if it's not null
    if (useremail) {
      payload.email = useremail;
    }
    // Only add provider_user_id if it exists and is not 'undefined'
    if (provider_user_id && provider_user_id !== 'undefined') {
      payload.provider_user_id = provider_user_id;
    }
    const response = await fetch(UNIFIED_API_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem("token")}`
      },
      body: JSON.stringify(payload)
    });
    console.log('received response:', response);

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP error! status: ${response.status}, body: ${text}`);
    }
    const data = await response.json();
    console.log('Verification response', data);
    return data.isValidUser;
  } catch (error) {
    console.error('Error verifying user:', error);
    return false;
  }
}

function handleSubscription() {
  const token = localStorage.getItem('token');
  if (!token) {
    Toast.error("No token found—please log in again.");
  } else {
    const params = new URLSearchParams({
      app_id: "pricing-calculator",
      token: token
    });
    window.location.href = "subscribe.html?" + params.toString();
  }
}

async function verifysubscriptionWithDatabase() {
  const useremail = localStorage.getItem("useremail");
  const provider_user_id = localStorage.getItem("provider_user_id");
  try {
    // Prepare the request payload
    const payload = {
      action: "checkStatus"
    };
    // Only add email if it's not null
    if (useremail) {
      payload.email = useremail;
    }
    // Only add provider_user_id if it exists and is not 'undefined'
    if (provider_user_id && provider_user_id !== 'undefined') {
      payload.provider_user_id = provider_user_id;
    }
    const response = await fetch(UNIFIED_API_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    console.log('received response:', response);

    if (!response.ok) {
      console.error('API Error Response:', await response.text());
      throw new Error(`HTTP error! status: ${response.status}, body: ${text}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Error verifying subscription:', error);
    return {
      isSubscribed: false,
      uploadCount: 0,
      maxUploads: 3,
      remainingUploads: 3
    };
  }
}

async function checkSubscriptionStatus() {
  const useremail = localStorage.getItem("useremail");
  const data = await verifysubscriptionWithDatabase();
  const isSubscribed = data.isSubscribed
  const subscriptionStatusDiv = document.getElementById('subscriptionStatus');
  const subscribeButtonContainer = document.getElementById('subscribeButtonContainer');

  if (data.isSubscribed) {
    // User is subscribed - show premium status
    subscriptionStatusDiv.innerHTML = `
                    <div class="premium-badge">
                        <strong>Premium User:</strong> Unlocked Premium Access
                    </div>
                    <div>File Uploads: <span id="uploadCountDisplay">${data.uploadCount}</span>/<span id="maxUploads">${data.maxUploads}</span></div>
                `;
    // Hide subscribe button
    subscribeButtonContainer.style.display = 'none';
  } else {
    // User is not subscribed - show free tier limits
    subscriptionStatusDiv.innerHTML = `
                    <strong>Free Tier Limits:</strong>
                    <div>File Uploads: <span id="uploadCountDisplay">${data.uploadCount}</span>/<span id="maxUploads">${data.maxUploads}</span></div>
                `;
    // Show subscribe button
    subscribeButtonContainer.style.display = 'block';
  }
}

async function updateUsageCounters() {
  const useremail = localStorage.getItem("useremail");
  const data = await verifysubscriptionWithDatabase();

  // Update counters
  document.getElementById("uploadCountDisplay").textContent = data.uploadCount;
  document.getElementById("maxUploads").textContent = data.maxUploads;

  // Update subscription status display
  const statusMessage = document.getElementById("statusMessage");
  if (!statusMessage) {
    console.warn("Element with ID 'statusMessage' not found.");
    return;
  }
  if (data.isSubscribed) {
    statusMessage.innerHTML = '<div class="premium-badge"><strong>Premium User:</strong> Unlocked Premium Access</div>';
  } else {
    statusMessage.innerHTML = '<strong>Free Tier Limits:</strong>';
  }

  // Show/hide subscribe button
  document.getElementById("subscribeButtonContainer").style.display =
    data.isSubscribed ? 'none' : 'block';
}

document.addEventListener('DOMContentLoaded', function () {
  updateUsageCounters();
});

const uploadBox = document.getElementById("upload-box");
const fileInput = document.getElementById("file-input");
const urlInput = document.getElementById("video-url");
const summaryBox = document.getElementById("summary-box");
const summarizeBtn = document.getElementById("summarize-btn");
const clearBtn = document.getElementById("clear-btn");
const downloadBtn = document.getElementById("download-btn");
const playBtn = document.querySelector(".play-btn");
const audioPlayer = document.getElementById("summaryAudio");
const audioSource = audioPlayer.querySelector("source");

let selectedFile = null;
let summaryAudioUrl = "";
let highlightVideoUrl = "";

// Upload box interaction
uploadBox.addEventListener("click", () => fileInput.click());
uploadBox.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadBox.style.borderColor = "#7c3aed";
});
uploadBox.addEventListener("dragleave", () => {
  uploadBox.style.borderColor = "#ccc";
});
uploadBox.addEventListener("drop", (e) => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  handleFileSelect(file);
});
fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  handleFileSelect(file);
});

function handleFileSelect(file) {
  if (!file) return;
  const validTypes = ['video/mp4', 'video/avi', 'video/mov', 'video/x-msvideo'];
  if (!validTypes.includes(file.type)) {
    alert("Invalid video type");
    return;
  }
  if (file.size > 100 * 1024 * 1024) {
    alert("File too large. Max 100MB allowed.");
    return;
  }
  selectedFile = file;
  uploadBox.innerHTML = `<p><strong>${file.name}</strong> (${(file.size / 1024 / 1024).toFixed(2)} MB)</p>`;
}

summarizeBtn.addEventListener("click", async () => {
  summaryBox.innerText = "Processing...";
  audioPlayer.style.display = "none";
  summaryAudioUrl = "";
  highlightVideoUrl = "";
  // downloadBtn.disabled = true;

  if (selectedFile) {
    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const response = await fetch("http://localhost:8000/summarizer/upload", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      console.log("Full API response:", data);
      if (Array.isArray(data.highlights)) {
      console.log(`Total highlights received: ${data.highlights.length}`);
      data.highlights.forEach((clip, idx) => {
        console.log(`Highlight ${idx + 1}:`, clip);
        if (!clip.clip_url || !clip.text || clip.start_time == null || clip.end_time == null) {
          console.warn(`⚠️ Clip ${idx + 1} is missing required fields`);
        }
      });
    } else {
      console.warn("❌ No 'highlights' array found in response.");
    }
      

      summaryBox.innerText = data.summary || "No summary returned.";
      if (data.highlights && data.highlights.length > 0) {
        loadHighlights(data);
      }

       if (data.dubbed_versions && data.dubbed_versions.length > 0) {
        loadDubbedVersions(data);
      }

      if (data.audio_url) {
        summaryAudioUrl = data.audio_url;
        audioSource.src = summaryAudioUrl;
        audioPlayer.load();
        audioPlayer.style.display = "block";
      }
      if (data.highlight_video_url) {
        highlightVideoUrl = data.highlight_video_url;
        downloadBtn.disabled = false;
      }
      if (data.highlight_clips && data.highlight_clips.length > 0) {
        loadHighlights({ highlights: data.highlight_clips });
      }

      console.log("Full API response:", data);

if (Array.isArray(data.highlight_clips)) {
  console.log(`🔍 Total highlight clips: ${data.highlight_clips.length}`);
  data.highlight_clips.forEach((clip, index) => {
    console.log(`🎬 Clip ${index + 1} URL: ${clip.clip_url}`);
  });
} else {
  console.warn("❌ No highlight_clips array found in the response.");
}

    } catch (err) {
      summaryBox.innerText = "Error processing video.";
    }
  } else if (urlInput.value.trim() !== "") {
    try {
      const response = await fetch("http://localhost:8000/summarizer/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: urlInput.value }),
      });
      const data = await response.json();

      summaryBox.innerText = data.summary || "No summary returned.";
      if (data.highlights && data.highlights.length > 0) {
        loadHighlights(data);
      }

       if (data.dubbed_versions && data.dubbed_versions.length > 0) {
        loadDubbedVersions(data);
      }


      if (data.audio_url) {
        summaryAudioUrl = data.audio_url;
        audioSource.src = summaryAudioUrl;
        audioPlayer.load();
        audioPlayer.style.display = "block";
      }
      if (data.highlight_video_url) {
        highlightVideoUrl = data.highlight_video_url;
        downloadBtn.disabled = false;
      }
      if (data.highlight_clips && data.highlight_clips.length > 0) {
        loadHighlights({ highlights: data.highlight_clips });
      }

    } catch (err) {
      summaryBox.innerText = "Error processing URL.";
    }
  } else {
    summaryBox.innerText = "Please upload a video or paste a URL.";
  }
});

clearBtn.addEventListener("click", () => {
  selectedFile = null;
  fileInput.value = "";
  urlInput.value = "";
  summaryAudioUrl = "";
  highlightVideoUrl = "";
  uploadBox.innerHTML = `
    <div class="upload-icon">&#8682;</div>
    <p><strong>Drag & drop your video here</strong></p>
    <p>Or click to browse (MP4, AVI, MOV up to 100MB)</p>
  `;
  summaryBox.innerText = "Your summary will appear here";
  audioPlayer.style.display = "none";
  downloadBtn.disabled = true;
  const dropdown = document.getElementById("highlight-dropdown");
  dropdown.innerHTML = '<option value="">-- Select Highlight --</option>';
  const video = document.getElementById("highlight-player");
  if (video) {
    video.pause();
    video.src = "";
    video.load();
    video.style.display = "none";
  }
  highlights = [];
  

});

downloadBtn.addEventListener("click", () => {
  console.log("Download button clicked!");
  console.log("highlightVideoUrl =", highlightVideoUrl);

  if (!highlightVideoUrl || highlightVideoUrl.trim() === "") {
    alert("No video to download. Please upload and summarize a video first.");
    return;
  }
  window.open(highlightVideoUrl, "_blank");
});


document.getElementById("Sign-out").addEventListener("click", () => {
  const signoutUrl = "https://www.bellblazetech.com/our-solutions";
  window.location.href = signoutUrl;
});

document.getElementById("contact-us").addEventListener("click", () => {
  const contactusUrl = "https://www.bellblazetech.com/contact";
  window.open(contactusUrl, "_blank");
});



async function createPaymentOrder() {
  const username = localStorage.getItem("username") || "Guest";
  const useremail = localStorage.getItem("useremail") || "guest@example.com";
  const providerUserId = localStorage.getItem("provider_user_id") || "000000";
  const phone = "9999999999"; // You can fetch or ask this dynamically if needed

  const res = await fetch("http://localhost:8000/payment/create-payment-order", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: username,
      email: useremail,
      phone: phone,
      app_id: APP_ID,// 👈 sends "video_summarizer"
      token: localStorage.getItem("token")
    })
  });

  const data = await res.json();

  const options = {
    key: data.key,
    amount: data.amount,
    currency: "INR",
    order_id: data.order_id,
    handler: function (response) {
      alert("Payment successful!");
      // Redirect to the Lambda-generated callback URL
      if (data.callback_url) {
        window.location.href = data.callback_url;
      }
    }
  };

  const rzp = new Razorpay(options);
  rzp.open();
}


let highlights = []; // This will be filled from API response

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

function loadHighlights(data) {
  highlights = data.highlights || [];
  const dropdown = document.getElementById("highlight-dropdown");
  dropdown.innerHTML = '<option value="">-- Select Highlight --</option>';

  if (highlights.length === 0) {
    alert("No highlight clips available for this video.");
    return;
  }

  let validCount = 0;

  highlights.forEach((clip, index) => {
    const duration = clip.end_time - clip.start_time;
    if (duration >= 20) { // ✅ Only include clips ≥ 20 seconds
      const durationLabel = formatDuration(duration);
      const option = document.createElement("option");
      option.value = index;
      option.text = `${clip.text} [${durationLabel}]`;
      dropdown.appendChild(option);
      validCount++;
    }
  });

  if (validCount === 0) {
    alert("No highlight clips longer than 20 seconds were found.");
  }
}


function playSelectedClip() {
  const selectedIndex = document.getElementById("highlight-dropdown").value;
  if (selectedIndex === "") return;

  const clip = highlights[selectedIndex];
  const player = document.getElementById("highlight-player");
  const container = document.getElementById("highlight-container");

  if (clip && clip.clip_url) {
    player.src = clip.clip_url;
    container.style.display = "block";

    // Clear previous tracks
    player.querySelectorAll("track").forEach(track => track.remove());

    // Create VTT subtitle dynamically from text, start, end
    let vttContent = "WEBVTT\n\n";
    if (clip.sentences && clip.sentences.length > 0) {
      clip.sentences.forEach(sentence => {
      const start = formatVTTTimestamp(sentence.start_time - clip.start_time);
      const end = formatVTTTimestamp(sentence.end_time - clip.start_time);
      vttContent += `${start} --> ${end}\n${sentence.sentence}\n\n`;
     });
    } else {
      vttContent += `00:00:00.000 --> ${formatVTTTimestamp(clip.end_time - clip.start_time)}\n${clip.text}\n\n`;
    }
    const blob = new Blob([vttContent], { type: 'text/vtt' });
    const vttURL = URL.createObjectURL(blob);

    const track = document.createElement('track');
    track.kind = 'subtitles';
    track.label = 'English';
    track.srclang = 'en';
    track.src = vttURL;
    track.default = true;
    player.appendChild(track);

    player.load();
    player.play();
     player.onloadedmetadata = () => {
      if (player.textTracks.length > 0) {
        player.textTracks[0].mode = 'showing';
      }
    };
  }
}

function formatVTTTimestamp(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = (seconds % 60).toFixed(3);

  return `${pad(hours)}:${pad(minutes)}:${padSeconds(secs)}`;
}

function pad(num) {
  return String(num).padStart(2, '0');
}

function padSeconds(secs) {
  return secs.toString().padStart(6, '0').replace('.', ',');
}




document.getElementById("close-highlight").addEventListener("click", () => {
  const player = document.getElementById("highlight-player");
  const container = document.getElementById("highlight-container");

  player.pause();
  player.src = "";
  container.style.display = "none";
});



let dubbedVersions = [];

function loadDubbedVersions(data) {
  dubbedVersions = data.dubbed_versions || [];
  const dropdown = document.getElementById("dubbed-dropdown");
  dropdown.innerHTML = '<option value="">-- Select Language --</option>';

  if (dubbedVersions.length === 0) {
    alert("No dubbed versions available for this video.");
    return;
  }

  dubbedVersions.forEach((version, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.text = version.language.toUpperCase();
    dropdown.appendChild(option);
  });
}



function playSelectedDubbed() {
  const selectedIndex = document.getElementById("dubbed-dropdown").value;
  if (selectedIndex === "") return;

  const dubbed = dubbedVersions[selectedIndex];
  const player = document.getElementById("dubbed-player");
  const container = document.getElementById("dubbed-container");

  if (dubbed && dubbed.dubbed_video_url) {
    player.src = dubbed.dubbed_video_url;
    container.style.display = "block";

    // Clear previous tracks
    player.querySelectorAll("track").forEach(track => track.remove());

    // Add subtitle track if available
    if (dubbed.subtitles_url) {
      const track = document.createElement('track');
      track.kind = 'subtitles';
      track.label = 'English';
      track.srclang = 'en';
      track.src = dubbed.subtitles_url;
      track.default = true;
      player.appendChild(track);
    }

    player.load();
    player.play();
  } else {
    console.warn("Selected dubbed version is invalid or URL is missing.");
  }
}

document.getElementById("close-dubbed").addEventListener("click", () => {
  const player = document.getElementById("dubbed-player");
  const container = document.getElementById("dubbed-container");

  player.pause();
  player.src = "";
  container.style.display = "none";
});









