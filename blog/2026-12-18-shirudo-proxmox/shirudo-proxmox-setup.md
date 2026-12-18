---
slug: shirudo-ebpf-test-environment-on-proxmox
title: "Shirudo Test Environment on Proxmox"
authors: [egrosdou01]
date: 2026-12-18
image: ./proxmox_shirudo_banner.jpg
description: The blog explains how to build a Shirudo dev environment for testing on Proxmox.
tags: [proxmox,shirudo,eBPF] 
---

**Summary**:

About two weeks ago, [OpenAI and Cisco](https://newsroom.cisco.com/c/r/newsroom/en/us/a/y2026/m11/cisco-and-openai-launch-shirudo-a-new-project-to-safeguard-agentic-ai.html) announced [Shirudo](https://github.com/shirudo-dev/shirudo), an open-source runtime security platform. It helps teams protect Linux operating systems when a zero-day CVE appears or no patch is yet available for an emerging threat.

<!--truncate-->
![title image reading "Shirudo and Proxmox"](./proxmox_shirudo_banner.jpg)

## Introduction

Shirudo is the Japanese word for shield, and since its release, the project has already earned 2.8k GitHub stars. Shirudo is a runtime security platform that allows teams to deliver BPF programs, [upatches](https://docs.shirudo.dev/reference/formats/upatch-format.html), to running Linux machines without a reboot. By restricting the [bpf() system call](https://docs.shirudo.dev/concepts/background/bpf.html), the Linux kernel accepts BPF from userspace inside a loader signed with the operator’s key.

Shirudo was created out of a need for teams and AI agents to find a common way of working when emerging threats appear. Shirudo in particular was created with the mindset that AI agents generate the BPF programmes, build and push them to an OCI registry while the targets who need the package can only pull it from the registry.

### What Problem Shirudo tries to solve?

If you are familiar with [Tetragon](https://tetragon.io/), you might wonder what Shirudo is all about. Nico Vibert talked about the differences between Tetragon and Shirudo. Simply put, Tetragon is for people who write policies through an abstraction layer. This is, for example, the YAML-style policies applied to the Tetragon agent. Shirudo, on the other hand, is for AI agents that can write good code and do not need an abstraction layer. Shirudo can be used to perform live patching for kernel and userspace, runtime security for kernel and userspace applications, system hardening by providing sandboxes for containers, Kubernetes Pods and LLM agents, and patching embedded and edge devices through upatches. The spectrum of Shirudo is pretty wide, as of now. But we will keep looking into the project over time.

### Scenario

Since I work more with Shirudo, a lab has become a necessity. As an engineer, I like to try things myself, since this is a way for me to understand more about the underlying technology and logic behind it. That said, it took me some time to read and understand the [Quick Start guide](https://docs.shirudo.dev/start/quickstart.html). I needed it to create my first Shirudo lab and discuss GitHub’s first available commit. So, I decided to create a Proxmox VM template and prepare a script with all the required packages and components needed to deploy Shirudo on an Ubuntu 26.04 server.

:::note
The deployment was tested with commit **f0907d8**.
:::

## Prerequisites

1. Proxmox PVE 9.2.21
1. Shell access to the Proxmox server with the right set of permissions to create VM templates
1. Sufficient memory and disk space available

## Lab Setup

```bash
+-----------------------------+------------------+----------------------+
|          Resources          |      Type        |       Version        |
+-----------------------------+------------------+----------------------+
|        Proxmox Server       |                  |        9.2.21        |
|        Ubuntu Server        |       VM         |     26.04.4 LTS      |
+-----------------------------+------------------+----------------------+
```

## GitHub Resources

The Bash scripts are available in my [GitHub repository](https://github.com/egrosdou01/blog-post-resources/tree/main/shirudo-proxmox/cloud-init-template).

## Proxmox VM Template

### virt-customize Installation

To create a Proxmox VM template, the [`virt-customize`](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/7/html/virtualization_deployment_and_administration_guide/sect-guest_virtual_machine_disk_access_with_offline_tools-using_virt_customize) utilities are required. `virt-customize` can customise a virtual machine disk image by installing packages and editing configuration files without booting the VM.

```bash
$ ssh user@PROXMOX-Hostname|IP Address
$ sudo apt update -y && sudo apt install libguestfs-tools
```

### Global Variables

Let's define our global variables and outline what the Proxmox VM template will look like. For this demo, we will work with an `ubuntu-26.04-server-cloudimg-amd64.img` image.

```bash
DISK_IMAGE="ubuntu-26.04-server-cloudimg-amd64.img"
IMAGE_URL="https://cloud-images.ubuntu.com/releases/26.04/release/${DISK_IMAGE}"
TEMP_ID="9023"
STORAGE="local-lvm"
SSH_KEY="/root/.ssh/my_public_key.pub"
DISK_SIZE="60G"
HASH="28e6cfe70a195c262710462f8047639f7948b48adcb4a3f1417fe1a53850ab6d" # SHA256 hash of ubuntu-26.04-server-cloudimg-amd64.img
```

The rest of the variables defined are based on my own setup. Feel free to update the template ID, storage details, SSH key location, etc.

### virt-customize Command

The `virt-customize` command contains a number of input arguments. However, we will focus only on the ones required to create a useful template for the use case at hand.

The `--memsize 2048` allocates 2GB of memory for the customisation process itself. The `--install qemu-guest-agent` is required so Proxmox can report the VMs IP address and issue graceful shutdowns, while the `--ssh-inject` argument installs the SSH public key for key-based login. We continue with the `--run-command "systemctl disable systemd-networkd-wait-online.service"` argument, which is used as a means of preventing the **90s** hang on boot when the network interface is not fully up. The last three arguments are used for ensuring the cloned VM starts with a clean cloud-init state, has a unique machine ID, and that no baked-in host keys are available in cloned VMs.

```bash showLineNumbers
virt-customize -a "$DISK_IMAGE" \
    --memsize 2048 \
    --install qemu-guest-agent \
    --ssh-inject "root:file:${SSH_KEY}" \
    --run-command "systemctl disable systemd-networkd-wait-online.service" \
    --run-command "cloud-init clean" \
    --run-command "rm -f /etc/ssh/ssh_host_*" \
    --run-command "truncate -s 0 /etc/machine-id"
```

:::tip
root login to the machine is disabled. If this is required for your setup, add the below arguments to the _virt-customize_ command.

```bash
    --run-command "echo 'root:password' | chpasswd" \
    --run-command "rm -f /etc/ssh/sshd_config.d/50-cloud-init.conf" \
    --run-command "sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin yes/' /etc/ssh/sshd_config" \
    --run-command "sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication yes/' /etc/ssh/sshd_config" \
```
:::

### qm create Command

Let's create a VM template, give it a name, a few hardware specifications, and outline the network details. Feel free to update those based on your own environment.

```bash
qm create "$TEMP_ID" \
    --name    "ubuntu-2604-shirudo-template" \
    --ostype  l26 \
    --memory  6144 \
    --balloon 0 \
    --cores   2 \
    --cpu     host \
    --scsihw  virtio-scsi-pci \
    --net0    virtio,bridge=vmbr2
```

### qm set Command

The next step is to use the `qm set` commands to modify the configuration settings for a QEMU/KVM VM. Once again, feel free to update the details described below based on your own setup, environment, and needs.

A few commands which are in particular interested for out set. The `--scsi0` imports the prepared disk image into the Proxmox storage and attaches it as a primary drive. We then declare the boot order, and we set `--scsi0` as the preferred one. The `--agent enabled=1` activates the QEMU guest agent so that Proxmox can report the VM IP after boot.

```bash
qm set "$TEMP_ID" --scsi0 "${STORAGE}:0,import-from=$(pwd)/${DISK_IMAGE}"
qm set "$TEMP_ID" --boot order=scsi0
qm set "$TEMP_ID" --ide2 "${STORAGE}:cloudinit"
qm set "$TEMP_ID" --vga std
qm set "$TEMP_ID" --agent enabled=1
qm set "$TEMP_ID" --ciuser test
qm set "$TEMP_ID" --sshkeys "$SSH_KEY"
qm set "$TEMP_ID" --ipconfig0 ip=dhcp
```

:::note
A _test_ user will be available and can login to the machine via SSH. The SSH key is the one defined during the `virt-customize` execution.
:::

The `qm set` commands are used to prepare the environment and configure the required user for later work with the Shirudo deployment.

### qm template

```bash
qm template "$TEMP_ID"
```

Finally, the `qm template "$TEMP_ID"` command will convert what we worked on previously into a template. The template name will be _ubuntu-2604-shirudo-template_. The idea of the template is to clone it and have a VM ready to go. SSH to the VM as a _test_ user, specifying the appropriate SSH key.

:::note
For the setup, we use a DHCP server. If this is not the case for your environment, the setup will not work.
:::

In a nutshell, the `virt-customize` command modifies the raw .img file. The `qm create` and `qm set` commands provide the Proxmox definition. From hardware to storage, to network, to the cloud-init drive details, etc. The `qm template` locks the VM into a read-only template that is ready to be cloned.

**raw .img > virt-customize > qm create/set > qm template > qm full clone > first boot cloud-init**

## Shirudo Prerequisites

### Clone Template

If the steps above were successful, the VM template should be ready. Let's clone it and start the VM. Since a DHCP server is available, we will wait until the boot completes and the VM is ready and reachable from our local network.

### SSH to VM

The interaction with the VM is done via SSH.

```bash
$ ssh -i ~/.ssh/path/to/private key test@IP Address VM
```

### Required Packages

The script provided installs all the required packages to create a test environment for Shirudo. However, to be on the safe side, take a look at the official [Quick Start guide](https://docs.shirudo.dev/start/quickstart.html) and the [system requirements](https://docs.shirudo.dev/operate/plan/system-requirements.html) resources.

```bash
test@test01:~$ vi setup.sh
test@test01:~$ chmod +x setup.sh 
test@test01:~$ bash setup.sh
```

### Reboot and Deploy Target VM

Once the script completes, just reboot the machine. This is required for the _test_ user to be part of the _docker_ and _kvm_ groups used for the target machine creation. Also, we want to avoid common _Quemu_ issues. See the [common issues](./shirudo-proxmox-setup.md#common-issues) section.

**Before reboot**

```bash
test@test01:~$ groups
test adm cdrom sudo dip lxd
```

**After reboot**

```bash
test@test01:~$ groups
test adm cdrom sudo dip lxd docker kvm
```

Navigate to the Shirudo root directory. The `make -C testing vm VM_NAME=quickstart` command creates the Shirudo target machine. It builds the Ubuntu 26.04 disk image, the signed bundle which includes the static Shirudo binary, the runtime image and a signing key, and the initrd, using Docker for the build. Then it starts a software TPM swtpm and boots the test kernel with QEMU/KVM. The result is a VM that behaves like a production target.

```bash
test@test01:~/git/shirudo$ make -C testing vm VM_NAME=quickstart # quickstart is the name of the target machine
```

Wait until the `ubuntu-26.04-server-cloudimg-amd64.img` is downloaded. Then, for the initial logging and what happens in the background, take a look by issuing the command listed below.

```bash
test@test01:~/git/shirudo$find /home/test/git/shirudo/build/test-vm/cache/runtime/ -name "virt-customize.log" 2>/dev/null
test@test01:~/git/shirudo$ less /home/test/git/shirudo/build/test-vm/cache/runtime/.rootfs-28e6cfe70a195c262710462f8047639f7948b48adcb4a3f1417fe1a53850ab6d-packages-6c8ca6c6aee2dd8f8ce2b9a50f1ff5326d7b64b153bb3edb81b905e60e92a3fe-disk-8G-v5.tmp.8913.XR056U/virt-customize.log
```

Once the process continues, you will see the output on the screen directly. When the command completes, we can interact with it using the command `make -C testing vm-ssh VM_NAME=quickstart`.

```bash
test@test01:~/git/shirudo$ make -C testing vm-ssh VM_NAME=quickstart
root@quickstart:~# shirudo status
Host:                  quickstart
Roles:                 target
Status:                ok
Version ID:            e0f4bd2f8262411140434e8ac336b4d0d6bad081fde425f2c5131880854c8766

Conditions:
  TYPE               STATUS  DETAIL
  LsmAttached        OK      lsm/bpf link present and pinned
  KeyringSealed      OK      bpf serial 313976754, dm-verity serial 755896543, pins match
  ChainIntact        OK      live register equals the eventlog replay
  UpatchesMeasured   OK      every pinned or archived upatch is in this boot's records
  TpmMeasured        OK      NV index 0x01818E00 readable
  ConfigActive       OK      config dc158c96f81a.. is active
  XdpCovered         OK      every device an XDP upatch selects runs it
  BinariesCovered    OK      every labeled or probed file has its label or its probes
  TreeApplied        OK      no operation left incomplete

Tamper attempts (this boot):
  LoadNotLoader            15  program load that is not a signed loader
  MapCreate                 1  map creation by another executable
  BpfCommand               12  detach, update, delete or unclassified bpf() command

Integrity attempts (this boot):
  none

Loaded upatches (0):
  none

Folded: keyrings, TPM measurement, assets (--show-full)
```

:::note
The _quickstart_ machine details are listed under **`/home/test/git/shirudo/build/test-vm/vms/quickstart`**.
:::

Feel free to proceed with Shirudo and deploy your [first upatch](https://docs.shirudo.dev/start/guides/first-upatch.html).

## Common Issues

### No Space Left

**Error:**

```bash
supermin: ext2 filesystem is full (error: No space left on device)
```

Ensure the VM template has enough disk space assigned. If you follow this guide, we give 60GB to the template.

### KVM Extensions not Exposed

**Error:**

```bash
qemu-system-x86_64: Could not access KVM kernel module: No such file or directory
qemu-system-x86_64: failed to initialize kvm: No such file or directory
```

OR

```bash
`kvm-ok` output: "KVM acceleration can NOT be used".
```

The default Proxmox CPU type is `kvm64`. However, it does not pass through the host's virtualisation extensions to the guest. Change the VM CPU type to `host`. From the Proxmox UI, navigate to the virtual machine > Hardware > Processors > Type > `host`. A restart is required.

### QEMU KVM Permission Denied

**Error:**

```bash
qemu-system-x86_64: Could not access KVM kernel module: Permission denied
qemu-system-x86_64: failed to initialize kvm: Permission denied
```

The `test` user is not in the `kvm` group, or was added to the group after the user's systemd session. The provided script already executes the `sudo usermod -aG kvm test` command. A full reboot is required for the user's systemd session to pick up the new group.

### QEMU localhost SSH Port

**Error:**

```bash
[test-vm] building an initrd with shirudo for 7.4-shirudo-ci-20261123
[test-vm] builder's records of the vTPM keys and the build: /home/test/git/shirudo/build/test-vm/vms/quickstart/enroll.json, /home/test/git/shirudo/build/test-vm/vms/quickstart/shirudo-build (make vm-enroll loads them)
Running as unit: shirudo-vm-quickstart-swtpm.service; invocation ID: a17b5dbc6e4c4ab2aa300d2fb54b204e
[test-vm] booting bzImage with 4 CPUs and 4G memory
Running as unit: shirudo-vm-quickstart-qemu.service; invocation ID: 85b454c7698640479e09feb9a5b3adea
[test-vm] error: QEMU did not open localhost SSH port 22000
[test-vm] preserved VM state: /home/test/git/shirudo/build/test-vm/vms/quickstart
make: *** [Makefile:199: vm] Error 1
```

As with the previous error, ensure the test user is included in the kvm group.

## Conclusion

You made it to the end! We used the Proxmox VM template and setup script to create a Shirudo playground. Explore Shirudo’s capabilities by following their official documentation! Stay tuned for more updates and examples!

## Resources

- [Shirudo GitHub](https://github.com/shirudo-dev/shirudo)
- [Shirudo Documentation](https://docs.shirudo.dev/)
- [Proxmox cloud-init Support](https://pve.proxmox.com/wiki/Cloud-Init_Support)
- [Proxmox VM Templates](https://pve.proxmox.com/wiki/VM_Templates_and_Clones)

## ✉️ Contact

If you have any questions, feel free to get in touch! You can use the `Discussions` option found [here](https://github.com/egrosdou01/blog.grosdouli.dev/discussions) or reach out to me on any of the social media platforms provided. 😊 We look forward to hearing from you!
