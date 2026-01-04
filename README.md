# Gym Workout Tracker

A static web application for logging workouts using Google Sheets as the data store. Perfect for tracking your gym sessions from your phone with no backend server required.

## Features

- 📱 **Mobile-first design** - Optimized for use at the gym on your phone
- 🔐 **Google Sign-In** - Secure authentication using Google Identity Services
- 📊 **Google Sheets integration** - Uses Google Sheets as a lightweight database
- ✏️ **Edit past workouts** - View and modify previous workout entries
- 💾 **Automatic data sync** - All data stored securely in your Google Sheet

## Architecture

- **Frontend**: Static HTML/CSS/JavaScript (deployable to GitHub Pages)
- **Data Store**: Google Sheets API
- **Authentication**: Google Identity Services (OAuth 2.0)
- **No backend server required** - All operations run client-side

## Prerequisites

Before setting up the app, you'll need:

1. A Google account
2. A Google Cloud Project (free tier is sufficient)
3. A Google Sheet with the required structure (see below)
4. A GitHub account (for deployment, optional)

## Setup Instructions

### Step 1: Create and Configure Google Sheet

1. Create a new Google Sheet
2. Name the first sheet `Program` (exact name required)
3. Add the following columns in row 1:
   - `Day` (Column A)
   - `Exercise` (Column B)
   - `Sets` (Column C)
   - `Reps` (Column D)
   - `Notes` (Column E)

4. Add your workout program data:
   - Each row represents one exercise
   - The `Day` column should contain the program day (e.g., "Day 1", "Day 2")
   - If multiple exercises belong to the same day, only the first exercise needs the day value; subsequent exercises can leave the Day column empty
   - Fill in Exercise, Sets, Reps, and Notes for each exercise

5. Create a second sheet named `Workout_Entries` (exact name required)
6. Add the following columns in row 1:
   - `date` (Column A)
   - `program_day` (Column B)
   - `exercise` (Column C)
   - `weight` (Column D)
   - `notes` (Column E)

7. Leave the `Workout_Entries` sheet empty - the app will populate it

8. **Copy the Sheet ID** from the URL:
   - The URL looks like: `https://docs.google.com/spreadsheets/d/SHEET_ID_HERE/edit`
   - Copy the `SHEET_ID_HERE` portion

### Step 2: Set Up Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)

2. Create a new project (or select an existing one):
   - Click the project dropdown at the top
   - Click "New Project"
   - Enter a project name (e.g., "Gym Workout Tracker")
   - Click "Create"

3. Enable required APIs:
   - Go to "APIs & Services" > "Library"
   - Search for "Google Sheets API" and enable it
   - Search for "Google Identity Services API" and enable it (if available, though it may be enabled by default)

4. Configure OAuth Consent Screen:
   - Go to "APIs & Services" > "OAuth consent screen"
   - Select "External" user type (unless you have a Google Workspace account)
   - Click "Create"
   - Fill in the required fields:
     - **App name**: Gym Workout Tracker (or your preferred name)
     - **User support email**: Your email address
     - **Developer contact information**: Your email address
   - Click "Save and Continue"
   - On "Scopes" page, click "Add or Remove Scopes"
   - Search for and add: `https://www.googleapis.com/auth/spreadsheets`
   - Click "Update", then "Save and Continue"
   - On "Test users" page (if in testing mode), add your Google account email
   - Click "Save and Continue"
   - Review and go back to dashboard

5. Create OAuth Client ID:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth client ID"
   - Select "Web application" as the application type
   - Give it a name (e.g., "Gym Tracker Web App")
   - **Authorized JavaScript origins**:
     - For local testing: `http://localhost:8000` (or your local server port)
     - For GitHub Pages: `https://yourusername.github.io` (replace with your GitHub username)
     - You can add multiple origins
   - **Authorized redirect URIs**: Leave empty (not needed for this app)
   - Click "Create"
   - **Copy the Client ID** (you'll need this in the next step)
   - **Do NOT copy the Client Secret** - it's not needed for this app

### Step 3: Share Google Sheet

1. Open your Google Sheet
2. Click the "Share" button (top right)
3. Add the Google account email address that you'll use to sign in
4. Give it "Editor" permissions (the app needs write access to `Workout_Entries`)
5. Click "Send"

⚠️ **Important**: Only share the sheet with the Google account you'll use to sign in. Other users won't be able to access the sheet through the app unless they're also added as collaborators.

### Step 4: Configure the App

1. Open `index.html` in a text editor
2. Find the configuration section (near the bottom, before the closing `</body>` tag):
   ```html
   <script>
       window.CONFIG = {
           SPREADSHEET_ID: '', // Set this to your Google Sheet ID
           CLIENT_ID: '' // Set this to your OAuth Client ID
       };
   </script>
   ```
3. Fill in the values:
   - `SPREADSHEET_ID`: Paste the Sheet ID from Step 1
   - `CLIENT_ID`: Paste the OAuth Client ID from Step 2

   Example:
   ```html
   <script>
       window.CONFIG = {
           SPREADSHEET_ID: '1ABC123xyz789',
           CLIENT_ID: '123456789-abcdefg.apps.googleusercontent.com'
       };
   </script>
   ```

### Step 5: Test Locally (Optional)

1. You can test the app locally using a simple HTTP server:
   
   **Python 3:**
   ```bash
   python -m http.server 8000
   ```
   
   **Node.js (with http-server):**
   ```bash
   npx http-server -p 8000
   ```
   
   **VS Code Live Server extension:**
   - Install the "Live Server" extension
   - Right-click `index.html` and select "Open with Live Server"

2. Open your browser and navigate to `http://localhost:8000`
3. Make sure your OAuth Client ID has `http://localhost:8000` in the authorized origins
4. Sign in with your Google account
5. Test the app functionality

### Step 6: Deploy to GitHub Pages (Optional)

1. Create a new GitHub repository (or use an existing one)
2. Push your files to the repository:
   ```bash
   git init
   git add index.html style.css app.js README.md
   git commit -m "Initial commit"
   git remote add origin https://github.com/yourusername/your-repo-name.git
   git push -u origin main
   ```
3. Go to your repository on GitHub
4. Click "Settings" > "Pages"
5. Under "Source", select the branch (usually `main` or `master`)
6. Click "Save"
7. Your app will be available at `https://yourusername.github.io/your-repo-name/`
8. **Update your OAuth Client ID** in Google Cloud Console:
   - Go back to "Credentials" > your OAuth client ID
   - Add `https://yourusername.github.io` to "Authorized JavaScript origins"
   - Save
9. **Update `index.html`** if needed (should already have the Client ID set)
10. Test the deployed app

## Usage

1. Open the app in your browser (local or deployed)
2. Click "Sign in with Google"
3. Select your Google account (the one you shared the sheet with)
4. Grant permission to access Google Sheets
5. Select a workout date (defaults to today)
6. Select a program day from the dropdown
7. Enter weights and notes for each exercise
8. Click "Save Workout" to save your entries

### Editing Past Workouts

1. Select a past date using the date picker
2. If a workout exists for that date, it will automatically load
3. Make your changes
4. Click "Save Workout" to update

## Data Structure

### Program Sheet

The `Program` sheet is read-only from the app. The trainer/coach edits this directly in Google Sheets.

- **Day**: Program day identifier (e.g., "Day 1", "Day 2")
- **Exercise**: Exercise name
- **Sets**: Number of sets
- **Reps**: Number of repetitions (can be a range like "5-8")
- **Notes**: Coaching notes or form cues

### Workout_Entries Sheet

The `Workout_Entries` sheet is managed by the app. Each row represents one exercise performed on a specific date.

- **date**: Workout date in YYYY-MM-DD format
- **program_day**: The program day that was followed
- **exercise**: Exercise name (must match Program sheet)
- **weight**: Weight used (numeric, can be decimal)
- **notes**: Optional workout notes

## Important Notes

- **One workout per day**: The app allows one workout per date. Saving a new workout for the same date will overwrite previous entries for that date.
- **No offline support**: The app requires an internet connection to function.
- **Sheet structure**: Do not change column names or sheet names in v1. The app assumes a fixed structure.
- **Permissions**: The app only requests access to Google Sheets, not your entire Google account.
- **No secrets in code**: All authentication is handled through OAuth. No API keys or secrets are stored in the code.

## Troubleshooting

### "Please configure SPREADSHEET_ID and CLIENT_ID"
- Make sure you've filled in the configuration in `index.html`

### "Authentication failed"
- Verify your OAuth Client ID is correct
- Check that the authorized origin matches your app URL (localhost or GitHub Pages)
- Make sure you're signed in with the Google account that has access to the sheet

### "Failed to load Program sheet" or "Failed to load Workout_Entries sheet"
- Verify the sheet names are exactly `Program` and `Workout_Entries` (case-sensitive)
- Check that the sheet is shared with your Google account
- Verify the Sheet ID is correct

### "Sheet not found" errors
- Double-check the Sheet ID in the configuration
- Ensure the sheet is shared with your Google account with Editor permissions

### OAuth consent screen shows "unverified app" warning
- This is normal for apps in testing mode
- Click "Advanced" > "Go to [App Name] (unsafe)" to continue
- After testing, you can submit for verification if you want to publish the app

## Security Considerations

- This is a proof-of-concept app, not production-hardened
- The app only requests minimal permissions (Google Sheets access)
- Data is stored in your own Google Sheet - you control access
- OAuth tokens are stored in browser memory only (not persisted)
- No backend server means no server-side security concerns

## Limitations (v1)

- No offline support
- No conflict resolution (last save wins)
- No role-based access (all users with sheet access can edit)
- Fixed schema (column changes require code updates)
- One workout per day only
- No set-level logging (only exercise-level)

## Future Enhancements (v2+)

Potential improvements for future versions:
- Migration to a proper database backend
- Offline support with sync
- Set-level tracking
- Progress charts and analytics
- Multiple workouts per day
- Role-based permissions
- Schema versioning

## License

This is a proof-of-concept application. Use at your own discretion.

## Support

For issues or questions:
1. Check the Troubleshooting section above
2. Verify your Google Cloud and Sheet setup
3. Check browser console for error messages
4. Ensure all setup steps were completed correctly