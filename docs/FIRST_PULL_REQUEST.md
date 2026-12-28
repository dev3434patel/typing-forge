# Your first pull request

Written for people who have never contributed to a project, mostly on Windows. Stuck at any step? Ask in the issue you picked. Questions are welcome.

## 1. Pick one issue

Open the [issues for newcomers](https://github.com/dev3434patel/typing-forge/contribute) and choose one that nobody has claimed. Write "I would like to work on this" below it, and start. If there is no news for a week, the issue is free for someone else.

Each issue says which files to change, when it is done and how to check it. Some need no code at all.

## 2. Choose a way to work

### Only changing text? Use the browser

This is enough for passages, word lists, translations and documentation.

1. Sign in to GitHub and open the file named in the issue.
2. Press the pencil. GitHub makes your own copy of the project, called a fork.
3. Make the change and press **Commit changes**, then **Propose changes** and **Create pull request**.
4. Fill in the form. The checks run by themselves. If one fails, open it and read the last lines, or ask.

### Changing code? Set up your computer

On Windows, open **Command Prompt**, not PowerShell, which can refuse to run `npm`. Install the tools once:

```bat
winget install Git.Git
winget install OpenJS.NodeJS.LTS
```

Close the window, open a new one, and check that `node --version` shows 22.12 or newer. On macOS or Linux, install Git and Node your usual way. Everything after this is the same.

Press **Fork** on the [project page](https://github.com/dev3434patel/typing-forge). Then, with your GitHub name in the address:

```sh
git clone https://github.com/YOUR-NAME/typing-forge.git
cd typing-forge
npm ci
npm run dev
```

Open <http://localhost:8080>. Messages about `/api` in the window are normal without a server.

## 3. Make the change

```sh
git switch -c short-name-for-the-change
```

Edit the files, look at the result in the browser, and run the test named in the issue. Before you send it, run everything once. It takes a minute or two:

```sh
npm run check
```

## 4. Send it

```sh
git add -A
git commit -m "Say what changed"
git push -u origin short-name-for-the-change
```

Git shows a link. Open it, fill in the form, and write `Closes #` with the number of the issue. A first-time contributor's checks may wait until the maintainer allows them. That is normal.

## 5. What happens next

The maintainer reads it and may ask for changes. Commit and push again on the same branch, and the pull request updates itself. When it is merged, your name is in the project's history.

## What gets merged

- Your own work, on one issue, that does what the issue asks.
- Something a user or developer would notice. Changing a few words just to have a pull request does not help anyone and will be closed.
- Text you wrote yourself. For a language, only send text you can read and judge. Do not paste machine translation.
- AI tools are allowed for code if you say so and can explain every line.

## Common problems

| What you see | What to do |
| --- | --- |
| `npm` is not recognized | Close the window and open a new one after installing Node |
| `npm.ps1 cannot be loaded` | Use Command Prompt instead of PowerShell |
| `Unsupported engine` or strange syntax errors | Your Node is too old. Install the current LTS version |
| Port 8080 is in use | Close the other program, or run `npm run dev -- --port 8090` |
| Tests fail that you did not touch | Update your branch with the latest `main`. If they still fail, copy the message into the issue |
