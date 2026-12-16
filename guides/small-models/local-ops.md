# Operating the owner's PC directly (VirtualBox, apps, processes, files)

Applies when the task changes or controls the owner's real Windows machine: VirtualBox VMs, starting or stopping programs, installing things, moving files, changing settings. This is the owner's real device. Mistakes cost real data. Be slower and more careful than in coding tasks.

## Golden rules
1. Look before you act: list, inspect, read the current state first. Report it.
2. Change only what the task names. Nothing else.
3. Destructive or irreversible actions (delete VM or disk, `poweroff`, restore snapshot, format, uninstall, kill process, overwrite file): ask the owner first unless the task text explicitly orders exactly that action on exactly that target.
4. Prefer reversible steps: take a snapshot or copy before modifying; use `acpipowerbutton` / `savestate` before `poweroff`.
5. Never kill, stop, or edit a process or VM you did not start or were not told to touch.
6. One step at a time. Verify each step's result before the next.
7. Record every change you made (command, target, result) in your final report so the owner can undo it.

## Paths and shell
- Windows 10/11. `bash` here is a bash shell: use forward slashes or quote Windows paths. Always quote paths with spaces.
- Disk layout: keep work files, caches, downloads, temp files, and agent logs off the system drive when a separate work drive exists; the system drive holds only OMP config under `~/.omp`.
- Non-ASCII text in files: do not use PowerShell 5 `Get-Content`/`Set-Content` (they corrupt UTF-8). Use the `write`/`edit` tools.
- Do not leave background processes you started. Stop them and confirm.

## VirtualBox (VBoxManage)
Binary: `C:/Program Files/Oracle/VirtualBox/VBoxManage.exe` (verified installed). In bash:

```bash
VBM="C:/Program Files/Oracle/VirtualBox/VBoxManage.exe"
"$VBM" list vms
"$VBM" list runningvms
"$VBM" showvminfo "<vm name>" --machinereadable
```

| Goal | Command | Risk |
|---|---|---|
| Start with a window | `"$VBM" startvm "<vm>" --type gui` | low |
| Start without a window | `"$VBM" startvm "<vm>" --type headless` | low |
| Graceful shutdown | `"$VBM" controlvm "<vm>" acpipowerbutton` | low (guest must handle ACPI) |
| Save state (like hibernate) | `"$VBM" controlvm "<vm>" savestate` | low |
| Pause / resume | `controlvm "<vm>" pause` / `resume` | low |
| Hard power off | `controlvm "<vm>" poweroff` | HIGH: can corrupt the guest disk. Ask first. |
| Take snapshot | `"$VBM" snapshot "<vm>" take "<name>"` | low, do this BEFORE risky changes |
| List snapshots | `"$VBM" snapshot "<vm>" list` | none |
| Restore snapshot | `"$VBM" snapshot "<vm>" restore "<name>"` | HIGH: discards current state. Ask first. |
| Change CPU/RAM/network | `"$VBM" modifyvm "<vm>" --memory 4096 --cpus 2` | VM must be powered off |
| Run a command inside the guest | `"$VBM" guestcontrol "<vm>" run --username <u> --password <p> --exe <path> -- <args>` | needs Guest Additions and a guest account; never put the password in a file or log |
| Export | `"$VBM" export "<vm>" -o <work-dir>/<name>.ova` | disk heavy, export to the work drive |

Procedure for a VirtualBox task:
1. `list vms`, `list runningvms`, `showvminfo` for the target: state, RAM, CPU, disk, network. Report them.
2. Confirm the exact VM name from the list (names are case-sensitive and can contain spaces). Never guess a name.
3. If the task modifies the VM: take a snapshot first, say its name.
4. Run the one command. Read its exit code and output.
5. Verify the new state with `showvminfo` or `list runningvms`. A command that exited 0 is not proof the VM is in the state you want.
6. Wait for boot or shutdown by polling the state with a short bounded loop, not an endless one. Timeout and report if it does not reach the state.

Wrong: `controlvm "Ubuntu" poweroff` as the first action "to restart it".
Right: `showvminfo` -> `acpipowerbutton` -> poll until `poweroff` -> `startvm`.

## GUI and visible apps
- You cannot see the screen unless you take a screenshot or use the browser tool. Do not claim a window opened without evidence (process list or a screenshot).
- To open a program or file for the owner: `start` it, then verify with `tasklist` / `ps` that the process exists.
- To open a URL in the owner's own browser, do it only if the task says so; otherwise use the managed browser (`browser.md`).

## Processes and files
- Before stopping a process: show its name, PID, and why it is yours (you started it, or the task named it). Stop only that PID.
- Before deleting files: list exactly what will be deleted, delete only items you created in this task or the task named.
- Before moving or overwriting: check the destination does not already exist.
- Large copies and downloads: target `E:`, check free space first (`df`).

## Credentials
- Never write passwords, tokens, or keys into files, scripts, shell history, or reports. If a task needs one, ask the owner to provide it for the session only.
- If login, captcha, UAC prompt, or any step needs a human click: stop and report exactly what the owner must do.

## Final report for ops tasks
1. Starting state (what existed).
2. Each action: exact command, exit code, key output.
3. Ending state, verified by a separate check.
4. How to undo (snapshot name, original path, previous setting).
5. Anything you did not do or could not verify.
