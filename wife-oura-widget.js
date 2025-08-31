// Wife OURA RPG Status Widget
// Add this script to Scriptable app

// ===== CONFIGURATION =====
const OURA_TOKEN = "<REPLACE_ME>"
const OPENAI_API_KEY = "<REPLACE_ME>"
const CACHE_DURATION = 1 * 60 * 60 * 1000 // 1 hour in milliseconds for more frequent updates

// ===== MAIN WIDGET FUNCTION =====
async function createWidget() {
  const widget = new ListWidget()
  
  // Cute gradient background
  const gradient = new LinearGradient()
  gradient.colors = [new Color("#FFE5F1"), new Color("#E5F3FF")]
  gradient.locations = [0.0, 1.0]
  widget.backgroundGradient = gradient
  
  // Add border effect
  widget.borderColor = new Color("#FFB6D9")
  widget.borderWidth = 2
  widget.cornerRadius = 12
  
  try {
    // Get cached OURA data
    const ouraData = await getCachedOuraData()
    
    // Title row with HP hearts on the right
    const headerStack = widget.addStack()
    headerStack.layoutHorizontally()
    headerStack.centerAlignContent()
    
    // Title on left
    const titleText = headerStack.addText("🐣 Meg Stats")
    titleText.font = Font.boldSystemFont(16)
    titleText.textColor = Color.black()
    titleText.minimumScaleFactor = 0.7
    
    // Spacer to push HP to right
    headerStack.addSpacer()
    
    // HP hearts on right (just the hearts, no text)
    const hpHearts = createHPHearts(ouraData.readiness)
    const hpContainer = headerStack.addText(hpHearts)
    hpContainer.font = Font.boldSystemFont(14)
    hpContainer.textColor = new Color("#8B0000")
    hpContainer.minimumScaleFactor = 0.6
    
    widget.addSpacer()
    
    // Funny context in the middle (can be 2 sentences)
    const funnyContext = await getFunnyContext(ouraData)
    const contextWidget = widget.addText(funnyContext)
    contextWidget.font = Font.systemFont(11)
    contextWidget.minimumScaleFactor = 0.5
    contextWidget.textColor = new Color("#4A4A4A")
    contextWidget.centerAlignText()
    
    widget.addSpacer()
    
    // Bottom row with sleep and activity
    const bottomStack = widget.addStack()
    bottomStack.layoutHorizontally()
    
    // Activity on bottom left
    const activityText = createSimpleStatus("Activity", ouraData.activity)
    const activityWidget = bottomStack.addText(activityText)
    activityWidget.font = Font.systemFont(10)
    activityWidget.textColor = new Color("#8B4500")
    activityWidget.minimumScaleFactor = 0.6
    
    // Spacer to push sleep to right
    bottomStack.addSpacer()
    
    // Sleep on bottom right
    const sleepText = createSimpleStatus("Sleep", ouraData.sleep)
    const sleepWidget = bottomStack.addText(sleepText)
    sleepWidget.font = Font.systemFont(10)
    sleepWidget.textColor = new Color("#2E4E8B")
    sleepWidget.minimumScaleFactor = 0.6
    
  } catch (error) {
    widget.addText("❌ Error loading data").font = Font.systemFont(12)
    widget.addText(error.toString()).font = Font.systemFont(10)
  }
  
  return widget
}

// ===== CACHING FUNCTIONS =====
function getCacheKey() {
  return "oura_data_cache"
}

function isCacheValid(timestamp) {
  if (!timestamp) return false
  const now = Date.now()
  const cacheTime = new Date(timestamp).getTime()
  return (now - cacheTime) < CACHE_DURATION
}

async function getCachedOuraData() {
  const cacheKey = getCacheKey()
  const fm = FileManager.iCloud()
  const cacheFile = fm.joinPath(fm.documentsDirectory(), cacheKey + ".json")
  
  // Try to load from cache
  if (fm.fileExists(cacheFile)) {
    try {
      const cachedData = JSON.parse(fm.readString(cacheFile))
      if (isCacheValid(cachedData.timestamp)) {
        return cachedData
      }
    } catch (error) {
      console.log("Cache read error:", error)
    }
  }
  
  // Fetch fresh data
  const freshData = await getOuraData()
  
  // Save to cache
  try {
    fm.writeString(cacheFile, JSON.stringify(freshData))
  } catch (error) {
    console.log("Cache write error:", error)
  }
  
  return freshData
}

// ===== OURA DATA FUNCTIONS =====
async function getOuraData() {
  const today = new Date().toISOString().split('T')[0]
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0]
  
  const headers = {
    "Authorization": `Bearer ${OURA_TOKEN}`
  }
  
  // Get readiness (today's readiness)
  const readinessUrl = `https://api.ouraring.com/v2/usercollection/daily_readiness?start_date=${yesterday}&end_date=${today}`
  const readinessReq = new Request(readinessUrl)
  readinessReq.headers = headers
  const readinessData = await readinessReq.loadJSON()
  
  // Get sleep score from daily_sleep endpoint
  const dailySleepUrl = `https://api.ouraring.com/v2/usercollection/daily_sleep?start_date=${yesterday}&end_date=${today}`
  const dailySleepReq = new Request(dailySleepUrl)
  dailySleepReq.headers = headers
  const dailySleepData = await dailySleepReq.loadJSON()
  
  // Get sleep duration from sleep sessions endpoint
  const sleepUrl = `https://api.ouraring.com/v2/usercollection/sleep?start_date=${yesterday}&end_date=${today}`
  const sleepReq = new Request(sleepUrl)
  sleepReq.headers = headers
  const sleepData = await sleepReq.loadJSON()
  
  // Get activity (include today for partial data)
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0]
  const activityUrl = `https://api.ouraring.com/v2/usercollection/daily_activity?start_date=${yesterday}&end_date=${tomorrow}`
  const activityReq = new Request(activityUrl)
  activityReq.headers = headers
  const activityData = await activityReq.loadJSON()
  
  // Extract latest scores
  const readiness = readinessData.data?.length > 0 ? readinessData.data[readinessData.data.length - 1].score || 0 : 0
  
  // Get sleep score from daily_sleep endpoint (which has the score field)
  const sleep = dailySleepData.data?.length > 0 ? dailySleepData.data[dailySleepData.data.length - 1].score || 0 : 0
  
  
  // For activity and steps, get the most recent data
  const activity = activityData.data?.length > 0 ? activityData.data[activityData.data.length - 1].score || 0 : 0
  const steps = activityData.data?.length > 0 ? activityData.data[activityData.data.length - 1].steps || 0 : 0
  
  
  
  // Get sleep duration from most recent night, fallback to previous if 0
  let sleepDuration = sleepData.data?.length > 0 ? (sleepData.data[sleepData.data.length - 1].total_sleep_duration || 0) / 3600 : 0
  
  
  // If sleep duration is 0, try previous day
  if (sleepDuration === 0 && sleepData.data?.length > 1) {
    sleepDuration = (sleepData.data[sleepData.data.length - 2].total_sleep_duration || 0) / 3600
  }
  
  // Get yesterday's data for comparison
  const yesterdayActivity = activityData.data?.length > 1 ? activityData.data[activityData.data.length - 2].score || 0 : 0
  const yesterdaySteps = activityData.data?.length > 1 ? activityData.data[activityData.data.length - 2].steps || 0 : 0
  const yesterdaySleep = dailySleepData.data?.length > 1 ? dailySleepData.data[dailySleepData.data.length - 2].score || 0 : 0
  const yesterdaySleepDuration = sleepData.data?.length > 1 ? (sleepData.data[sleepData.data.length - 2].total_sleep_duration || 0) / 3600 : 0
  
  return {
    readiness,
    sleep,
    activity,
    sleepDuration,
    steps,
    yesterdayActivity,
    yesterdaySteps,
    yesterdaySleep,
    yesterdaySleepDuration,
    timestamp: new Date().toISOString()
  }
}

// ===== STAT BAR CREATION =====
function createSimpleStatBar(emoji, label, score, emptyEmoji) {
  const maxBars = 5
  const filledBars = Math.round((score / 100) * maxBars)
  const emptyBars = maxBars - filledBars
  
  const filled = emoji.repeat(filledBars)
  const empty = emptyEmoji.repeat(emptyBars)
  
  return `${filled}${empty} ${label}: ${score}/100`
}

function createHPHearts(score) {
  const maxHearts = 5
  const filledHearts = Math.round((score / 100) * maxHearts)
  const emptyHearts = maxHearts - filledHearts
  
  const filled = "❤️".repeat(filledHearts)
  const empty = "🖤".repeat(emptyHearts)
  
  return `${filled}${empty}`
}

function createSimpleStatus(label, score) {
  return `${label}: ${score}%`
}

async function getFunnyContext(ouraData) {
  if (!OPENAI_API_KEY) {
    return "Player Meg is in adventure mode!"
  }
  
  try {
    const now = new Date()
    const hour = now.getHours()
    const timeOfDay = hour < 6 ? "late night" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : hour < 21 ? "evening" : "night"
    
    const prompt = `You are a cheeky British AI assistant helping a husband manage his wife Meg. Generate a funny, dramatic 1-2 sentence management advisory based on her biometric data:

Today metrics:
- Energy Level: ${ouraData.readiness}/100
- Sleep Quality: ${ouraData.sleep}/100  
- Activity Performance: ${ouraData.activity}/100
- Sleep Duration: ${ouraData.sleepDuration.toFixed(1)} hours
- Steps Taken: ${ouraData.steps}
- Current Time: ${timeOfDay} (${hour}:${now.getMinutes().toString().padStart(2, '0')})

Yesterday metrics:
- Activity: ${ouraData.yesterdayActivity}/100
- Steps: ${ouraData.yesterdaySteps}
- Sleep Quality: ${ouraData.yesterdaySleep || 0}/100 vs today's ${ouraData.sleep}/100
- Sleep Duration: ${(ouraData.yesterdaySleepDuration || 0).toFixed(1)}h vs today's ${ouraData.sleepDuration.toFixed(1)}h

MANAGEMENT GUIDELINES:
- High metrics = confident wife, low maintenance mode
- Low metrics = deploy emergency protocols (tea, snacks, Netflix)
- Use British expressions: jammy, brilliant, proper, chuffed, knackered, blimey, crikey, ace, smashing
- Reference UK treats: tea, hobnobs, digestives, biscuits, Yorkshire tea, crumpets, chippy
- Time-based recommendations: morning=brew up, afternoon=snack deployment, evening=telly time
- Include tactical advice for optimal wife management
- Keep it cheeky, affectionate, and dramatically helpful
- No emojis in response

Examples:
- "Wife operating at peak performance - minimal intervention required, perhaps celebratory hobnobs"
- "Danger zone detected: Deploy emergency tea protocol and activate Netflix immediately"
- "Meg's running on fumes - tactical retreat advised, arm yourself with digestives"
- "Queen is properly chuffed today - excellent time for difficult conversations"
- "Low battery mode activated - approach with Yorkshire tea and zero expectations"

Output a single sentence (with 1 to 2 phrases). Do not add any "-" or quotes.
You are providing this recommend to the husband.
`

    const gptRequest = new Request("https://api.openai.com/v1/chat/completions")
    gptRequest.method = "POST"
    gptRequest.headers = {
      "Authorization": `Bearer ${OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    }
    gptRequest.body = JSON.stringify({
      model: "gpt-3.5-turbo",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 150,
      temperature: 0.9
    })
    
    const gptResponse = await gptRequest.loadJSON()
    let content = gptResponse.choices[0].message.content.trim()
    // Remove quotes if present
    if (content.startsWith('"') && content.endsWith('"')) {
      content = content.slice(1, -1)
    }
    return content
    
  } catch (error) {
    return "Player Meg is in adventure mode!"
  }
}


// ===== WIDGET SETUP =====
const widget = await createWidget()

if (config.runsInWidget) {
  Script.setWidget(widget)
} else {
  widget.presentMedium()
}

Script.complete()