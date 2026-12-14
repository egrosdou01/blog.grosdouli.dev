---
slug: sveltos-dashboard-1180-updates
title: "Sveltos Dashboard Updates: Better Visibility Across Your Fleet"
authors: [egrosdou01]
date: 2026-12-17
image: sveltos_dashboard_v1180.png
description: The guide goes through the Sveltos dashboard updates and the brand new features.
tags: [kubernetes,sveltos,day2operations,rke2]
keywords: [Sveltos,Day2Operations,RKE2]
---

**Summary**:

With the last two or three [Sveltos](https://github.com/projectsveltos/addon-controller) releases, a refresh of the Sveltos dashboard is available for users. In [previous posts](../2026-09-20-sveltos-oidc-keycloak/sveltos-oidc-keycloak.md), we discussed authenticating users to the Sveltos dashboard using OIDC authentication. This was only the beginning. With Sveltos **v1.17.0**, **v1.18.0**, we received improved dashboard performance by introducing paginated, on-demand resource listing with filtering and matching resource counts per cluster. Additionally, we can deploy `ClusterProfile`/`Profile` resources using the UI (edit permissions), and profile rollout visibility with per-cluster status (updated, updating, waiting, paused, not ready) and a rollout summary are now visible.

<!--truncate-->

![title image reading "Sveltos Dashboard"](sveltos_dashboard_v1180.png)

## Introduction

Being an engineer working with DevOps/Platform Engineering teams, I tend to use the command line or automated ways to deploy, check, and validate resources on Kubernetes clusters, developer environments, etc. That also applies while working with [Sveltos](https://projectsveltos.io/main/) to manage fleets of clusters.

In previous posts, we used the [Sveltos command line utility (optional component)](https://projectsveltos.io/main/getting_started/sveltosctl/sveltosctl/) to get information about Sveltos add-ons and deployments across fleets; however, with the updated Sveltos dashboard, the way of working has shifted. Most of the recent improvements, fixes, and available features are coming directly from the community, pointing to the fact that the Sveltos dashboard is a vital component when it comes to fleet management.

The Sveltos dashboard is not part of the generic Sveltos installation, but can be installed as a Helm chart or a manifest. For more information about the installation, take a look at the [dashboard installation section](https://projectsveltos.io/main/getting_started/optional/dashboard/). The Sveltos dashboard is a way for Platform and tenant admins to allow users to see and check the resources deployed and managed by Sveltos. It supports authentication via **manual Kubernetes token creation** or via **OIDC**. Two dashboard `ClusterRoles` are available by default: the `sveltos-dashboard-viewer` and the `sveltos-dashboard-editor`. For more details about the available `ClusterRoles`, take a look at the [official documentation](https://projectsveltos.io/main/getting_started/optional/dashboard/#dashboard-clusterroles). 

In today's post, we will provide an outline of what changed with the latest Sveltos dashboard version and how teams can use it in the best way possible. If you are interested in an example of how to deploy the Sveltos dashboard with Keycloak, take a look at the [Sveltos Dashboard with Keycloak OIDC Authentication post](../2026-09-20-sveltos-oidc-keycloak/sveltos-oidc-keycloak.md).

## Lab Setup

```bash
+-------------------------+--------------+------------------+
|        Resources        |     Type     |     Version      |
+-------------------------+--------------+------------------+
|   Management Cluster    |     RKE2     |  v1.36.5+rke2r1  |
|        Sveltos          |  Helm Chart  |     v1.18.0      |
|   Sveltos Dashboard     |  Helm Chart  |     v1.18.0      |
+-------------------------+--------------+------------------+
```

## Prerequisites

1. A Kubernetes cluster
1. Helm and kubectl installed
1. Sveltos installed

## Sveltos Dashboard - Installation Details

The Sveltos dashboard can be installed either as a manifest file or as a Helm chart. Take a look at the [dashboard installation details](https://projectsveltos.io/main/getting_started/optional/dashboard/#manifest-installation) for more information on the topic. Since the Helm chart installation allows us to define the required values for the dashboard and how we can authenticate, we will use the Helm chart installation.

### Manual Kubernetes Token Authentication

```bash
$ helm repo add projectsveltos https://projectsveltos.github.io/helm-charts
$ helm repo update
```

```bash
$ helm install sveltos-dashboard projectsveltos/sveltos-dashboard -n projectsveltos
```

### OIDC Authentication

```bash
$ helm repo add projectsveltos https://projectsveltos.github.io/helm-charts
$ helm repo update
```

```bash
$ helm install sveltos-dashboard projectsveltos/sveltos-dashboard -n projectsveltos \
  --set auth.oidc.issuer=https://<Keycloak domain>/realms/test-realm \
  --set auth.oidc.clientId=sveltos-dashboard \
  --set auth.oidc.redirectUri=https://<Sveltos dashboard domain>/oidc-callback
```

:::note
The example output is for Keycloak. If another OIDC authenticator is used, take a look at the [official documentation](https://projectsveltos.io/main/getting_started/optional/dashboard/#oidc-authentication) for more details.
:::

Ensure the deployment is successfully deployed, and the relevant dashboard components are in a **Running** state.

```bash
$ kubectl get pods -n projectsveltos -l app.kubernetes.io/instance=sveltos-dashboard,app.kubernetes.io/name=sveltos-dashboard
NAME                                 READY   STATUS    RESTARTS   AGE
dashboard-6f7b5df444-flwgl           1/1     Running   0          1h
ui-backend-manager-c7649c7bd-65xjd   1/1     Running   0          1h
```

## Default Permissions

Going through the documentation, there are two available `ClusterRole` resources ready for the Platform and tenant admins team to utilise. The available `ClusterRole` resources can be listed using the command `kubectl get clusterrole | grep -i sveltos-dashboard`. The RBAC details are listed [here](https://github.com/projectsveltos/ui-backend/tree/main/config/user-rbac).

### Dashboard Viewer

With the viewer `ClusterRole`, the bound accounts will be able to see everything the Sveltos dashboard displays. Follow the commands listed below to create a new service account with the preferred set of permissions.

:::note
For this demonstration, we use an **Editor** `ClusterRole` account.
:::

#### ClusterRoleBinding

```bash
$ kubectl create sa sveltos-dashboard-viewer
$ kubectl create clusterrolebinding sveltos-dashboard-viewer-crb --clusterrole sveltos-dashboard-viewer --serviceaccount default:sveltos-dashboard-viewer
$ kubectl create token sveltos-dashboard-viewer --duration=2h
```

The commands above create a service account with access to everything the Sveltos dashboard displays.

#### RoleBinding

```bash
$ kubectl create sa sveltos-dashboard-viewer -n staging
$ kubectl create rolebinding sveltos-dashboard-viewer-rb --clusterrole sveltos-dashboard-viewer --serviceaccount staging:sveltos-dashboard-viewer -n staging
$ kubectl create token sveltos-dashboard-viewer -n staging --duration=2h
```

Limit access to the `staging` namespace only. Once logged-in, only Sveltos managed clusters, including Cluster API (CAPI) clusters in the `staging` namespace, will be visible.

### Dashboard Editor

To allow a service account to have edit access to the Sveltos dashboard, follow the command listed below and create either a `ClusterRoleBinding` or a `RoleBinding` resource.

#### ClusterRoleBinding

```bash
$ kubectl create sa sveltos-dashboard-editor
$ kubectl create clusterrolebinding sveltos-dashboard-editor-crb --clusterrole sveltos-dashboard-editor --serviceaccount default:sveltos-dashboard-editor
$ kubectl create token sveltos-dashboard-editor --duration=2h
```

#### RoleBinding

```bash
$ kubectl create sa sveltos-dashboard-editor -n staging
$ kubectl create rolebinding sveltos-dashboard-editor-rb --clusterrole sveltos-dashboard-editor --serviceaccount staging:sveltos-dashboard-editor -n staging
$ kubectl create token sveltos-dashboard-editor --duration=2h
```

Paste the token generated from the third command into the Sveltos dashboard. The service account has either view or edit permissions and that goes based on the commands executed above.

![title image reading "Sveltos Dashboard Overview"](sveltos_dashboard_capi_not_ready.png)

## Sveltos Features

### Dashboard Overview

The Sveltos dashboard landing page (Overview) summarises everything Sveltos has deployed across the fleet. It acts as a single pane of glass for all Sveltos deployments. The clusters and profiles we see depend on the RBAC permissions assigned to the logged-in service account.

To view the clusters, select **Clusters** from the left-hand menu. The page contains two sections: _SveltosCluster_ and _ClusterAPI_. In the _SveltosCluster_ section of our demonstration, we see three managed clusters plus the mgmt cluster.

![title image reading "Sveltos Dashboard Clusters Overview"](sveltos_dashboard_clusters_overview.png)

The status of each of the clusters is outlined below.

| Cluster | Status | Indicator |
|---|---|---|
| **staging01** | Unhealthy | Orange outline |
| **edge01** | Healthy | None |
| **staging02** | Healthy | None |

The icons to the right side of each cluster name give us a quick status check.

- **Exclamation icon:** The cluster has a health issue
- **Upgrade icon:** An update is available for a deployment on the cluster

Let's pivot to the unhealthy cluster. The first section of the screen contains general information about the cluster, the version it runs, the labels attached to it, the namespace it was registered in, etc.

The **Addons** section, a bit further below includes all the resources deployed in the cluster. The different tabs and their meaning are explained in the table listed below.

| Section | What it shows | Details |
|---|---|---|
| **Helm Charts** | Helm charts deployed to the cluster | The **Update Available** column shows the newer chart version you can upgrade to |
| **Resources** | Kubernetes resources (manifests) deployed by Sveltos | Lists each manifest applied to the cluster |
| **Profiles** | The `ClusterProfile` or `Profile` resources used for the deployment | Shows why a deployment failed, with a descriptive error message. Click on the "View Error" button |
| **Unhealthy Resources** | Deployed resources that are failing health checks | If health monitoring is not set up, the page displays: *"Nothing is monitored on this cluster: no profile has health monitoring enabled and there are no health reports."* For more information about the Sveltos Health Monitorting capabilities, take a look [here](https://projectsveltos.io/main/features/health_monitoring/) |

![title image reading "Sveltos Dashboard Unhealthy Profiles"](sveltos_dashboard_staging01_helm_charts.png)

![title image reading "Sveltos Dashboard Unhealthy Profiles"](sveltos_dashboard_unhealthy_profiles.png)

A healthy cluster shows the same **Addons** sections, but with healthy status indicators and no failure messages.

![title image reading "Sveltos Dashboard Add-ons Helm Chart"](sveltos_dashboard_resources_helm_charts.png)

![title image reading "Sveltos Dashboard Add-ons Profiles"](sveltos_dashboard_profiles.png)

For any CAPI cluster, the same view as the _Sveltosclusters_ is outlined.

### Profiles

If the logged in service account has edit permissions for either a `ClusterRoleBinding` or a `RoleBinding` resource, we can create `ClusterProfile` or `Profile` resources.

Let's take a look at how to create a new `ClusterProfile`, which is a cluster wide resource in the management cluster.

1. Navigate to **Profile** > **+ New Profile**
1. Click the **ClusterProfile** tab
1. Define a **Name** for the ClusterProfile and optionally a tier number
1. Continue to the **Cluster Selector** and add the related labels. In this section, we define the Sveltos managed clusters we would like to match.
1. Finally, define what kind of resources we would like to include in our Profile resource. Many options are available. Choose the option that makes sense for your use case. In this demonstration, we will deploy a new Helm chart and a Raw YAML resource.

The difference between a `ClusterProfile` and a `Profile` resource is that the second requires a **Name** and a **Namespace** definition since it applies to a dedicated namespace.

#### Helm chart

![title image reading "Sveltos Dashboard Add-on External Secrets"](external_secrets_clusterprofile.png)

#### Raw YAML

![title image reading "Sveltos Dashboard Add-on Raw YAML"](sveltos_dashboard_raw_yaml.png)

Once the `ClusterProfile/Profile` resources are applied to a set of clusters, pivot back to the **Clusters** section, click on the cluster of interest, and navigate to the **Addons** section. Alternatively, simply go to the **Profiles** section and click on the Profile created.

![title image reading "Sveltos Dashboard Profiles View"](sveltos_dashboard_generic_profiles.png)

:::note
If we try to deploy a `ClusterProfile` or anything that does not meet the RBAC defined for the logged-in service account, a 401 message will appear on the screen.
:::

:::tip
To bring resources from a URL or an OCI registry, pivot to the Remote URL section.
:::

#### Delete Profile

Pivot to the **Profile** section. Whether a `ClusterProfile`/`Profile` resource was created from the UI or not, we can delete resources by clicking the "Delete" button in the top-right corner of the screen. Ensure the logged-in account has the right set of permissions to do that. If not, a 401 will be returned to the screen.

![title image reading "Sveltos Dashboard Delete Profile"](sveltos_dashboard_profile_view.png)

### Events

If the [Sveltos Event Framework](https://projectsveltos.io/main/events/addon_event_deployment/) is enabled, the related resources will be visible here. Take a look at the [Sveltos official documentation](https://projectsveltos.io/main/events/addon_event_deployment/) for more details.

## MCP Integration

The Sveltos dashboard is designed to enhance users' troubleshooting experience by integrating a built-in Sveltos MCP client. A defined client connects directly to the Sveltos MCP server, providing powerful diagnostic capabilities right from the user interface. This will be introduced in the next blog post.

## Conclusion

Having yet another dashboard might not be a top priority for teams. However, when we manage a fleet, the recent Sveltos dashboard updates give teams everything they need to know about what is happening across it. Cluster health, available Helm chart updates, and failed deployments are all visible in a single pane of glass! Stay tuned for more!

## Resources

- [Sveltos Quick Start](https://projectsveltos.io/main/getting_started/install/quick_start/)
- [Sveltos Dashboard](https://projectsveltos.io/main/getting_started/optional/dashboard/)

## ✉️ Contact

If you have any questions, feel free to get in touch! You can use the `Discussions` option found [here](https://github.com/egrosdou01/blog.grosdouli.dev/discussions) or reach out to me on any of the social media platforms provided. 😊 We look forward to hearing from you!

## 👏 Support this project

Every contribution counts! If you enjoyed this article, check out the Projectsveltos [GitHub repo](https://github.com/projectsveltos). You can [star 🌟 the project](https://github.com/projectsveltos/addon-controller) if you find it helpful.

The GitHub repo is a great resource for getting started with the project. It contains the code, documentation, and many more examples.

Thanks for reading!

## Series Navigation

| Part | Title |
| :--- | :---- |
| [Part 1](./sveltos-dashboard-v1180.md) | Sveltos Dashboard v1.18.0 Updates |
| Part 2 | Sveltos Dashboard and MCP usage |
