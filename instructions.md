# Torlink

## Documentation

[Upstream Torlink](https://git.bairon.dev/baairon/torlink) covers the original terminal client. The StartOS package provides a smaller browser interface with its own storage and sharing controls.

## What you get on StartOS

Download public BitTorrent v1 files you have permission to distribute. A Linux installer is a good example. Torlink uses public peer discovery. Other participants can see your public IP address and torrent hash. Opening the web interface over Tor does not route transfers through Tor.

## Getting set up

1. Decide where files belong. For a local shared folder or an attached SSD or HDD, first grant Torlink read and write access to a dedicated volume in StartOS. Network shares are excluded. If a granted drive is missing, update StartOS. Older builds may not identify the drive type. Internal storage works without a grant.
2. With Torlink stopped, run **Set storage and password**. Select the destination, save and copy the password into your password manager. Running this action again changes the password. Changing drives leaves existing files where they are.
3. Start Torlink and open **Web Interface** over HTTPS. Sign in. Press **S** to set a library limit and the space you want to keep free. The defaults are 25 GiB and 10 GiB.
4. Press **A** or tap **Add torrent**. Choose a public .torrent file or enter a magnet with a 40-character hexadecimal hash. Checking a magnet contacts peers. Check the size and destination, choose whether to seed, then confirm.

Only one transfer downloads at a time. Select a transfer with the arrows, open details with Enter and pause with Space. Resuming lets you choose sharing again. Seeding is off by default. You may opt in for 15 or 60 minutes after completion. Open a completed transfer to save a copy of a file in your browser.

## Storage and recovery

The quota counts the full size of all accepted transfers, including paused ones on other drives. Torlink checks the selected drive before a transfer and during writes. If space runs low, free space and resume. Torlink never deletes your media. To reclaim quota on a shared volume, stop Torlink, move the whole transfer folder shown in details somewhere safe, start Torlink and select **Release quota after moving files**. Browser downloads only copy a file. Use a shared volume if you need to move files regularly. The app has no file manager for private internal storage.

If a volume disconnects, reconnect the same volume and restore its write grant. Torlink will not switch destinations. After restarting, resume paused jobs to verify pieces already on disk. Some torrents have no reachable public peers. Trackers, web seeds and private torrents are unsupported.

Encrypted StartOS backups preserve settings, sign-in data, history and torrent metadata. **Save downloaded files separately.** For individual completed files, save a copy through the browser. For resumable media, stop Torlink and copy the entire shared torlink directory to independent storage. Preserve the hidden .volume marker, folder names, file ownership and permissions. Restore to the same grant before starting. Keep a separate copy when replacing a drive. A different grant or missing marker cannot resume an old shared folder. Internal downloads are absent after clean restore. Resume explicitly to obtain them again.
