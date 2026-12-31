---
slug: sveltos-agent-grouping-vcluster-multitenancy
title: "Sveltos Agent Grouping for Multi-tenant Setups with vCluster"
authors: [egrosdou01]
date: 2027-01-14
image: ./sveltos_vcluster_demo.png
description: The guide goes through the new Sveltos agent grouping feature for multitenant setups in agentless mode. vCluster is used for the multitenant setup while we explore how Sveltos ClusterPromotion functions and looks like from the Sveltos dashboard.
tags: [kubernetes,sveltos,day2operations,rke2,vcluster]
keywords: [Sveltos,Day2Operations,RKE2]
---

**Summary**:

How do you manage multi-tenant fleet deployments? What happens to operations at scale? How do you ensure resources in the management cluster stay under control? [Sveltos](https://projectsveltos.io/) release **v1.19.0** introduces the [agent grouping feature](https://docs.projectsveltos.io/main/getting_started/install/agentless_agent_grouping/#enabling-agent-grouping) available in agentless mode. In multi-tenant setups, Sveltos can manage many clusters under one agent located in the management cluster. This significantly improves resource utilisation in the management cluster while giving the flexibility to scale. In today's blog, we go through a multi-tenant setup using vCluster and explore how to install Sveltos in agentless mode with agent grouping enabled.

<!--truncate-->

## Motivation, Scenario, and Demo Outline

The series was motivated by the growing demand for on-demand, self-service Kubernetes clusters. Multi-tenancy requires less infrastructure, uses fewer resources, and keeps the control plane nodes alongside the management cluster under control. The demo has several moving pieces. A management cluster is the central point for deployments. [ArgoCD](https://argo-cd.readthedocs.io/en/stable/) or [Flux](https://fluxcd.io/) GitOps controllers are used to sync manifests from a git repository to that cluster. [vCluster](https://www.vcluster.com/) creates multi-tenant environments in seconds, and Sveltos, running in the management cluster, deploys add-ons and applications to the tenant clusters. The vCluster Platform and the Sveltos dashboard give us a complete picture of the environment and its deployments.

There are different ways to create on-demand tenant clusters. For example, a CI/CD pipeline to deploy a vCluster Helm chart through a GitOps approach. This is fine for a handful of clusters and works pretty well. Another example, taking into consideration a fleet, uses the Sveltos Event Framework to create environments automatically based on an event coming from a cluster or outside a cluster, NATS. This approach suits teams and organisations offering on-demand services at scale across on-prem and cloud environments. It shows the power of combining the right tools, and an example configuration will be available in part 3 of the series.

In part 1, we cover the multi-tenant setup with vCluster, the vCluster Platform, and Sveltos. This includes installing Sveltos and its dashboard in the management cluster, creating and registering tenant clusters with Sveltos, and finally, enabling the Sveltos agent grouping in agentless mode.

In part 2, we cover how Sveltos handles progressive rollouts with `ClusterPromotion`. We demonstrate how to create a pipeline deployment of Kyverno and cert-manager across different clusters, and we emphasise the pipeline view and the Sveltos dashboard.

## Diagram

![title image reading "Sveltos vCluster and ClusterPromotions Diagram"](sveltos_vcluster_demo.png)

From the diagram, it is clear that the central management cluster where ArgoCD/Flux and Sveltos are installed is the brain of our operations. For part 1, we create four vClusters across different locations (Service clusters), but if you want to explore how Sveltos Event Framework is used to create tenant clusters based on events, take a look at the blog post.

## Lab Setup

```bash
+-------------------------+--------------+------------------+
|        Resources        |     Type     |     Version      |
+-------------------------+--------------+------------------+
|   Management Cluster    |     RKE2     |  v1.36.5+rke2r1  |
|        Sveltos          |  Helm Chart  |     v1.19.0      |
|   Sveltos Dashboard     |  Helm Chart  |     v1.19.0      |
|        vCluster         |  Helm Chart  |     0.38.1       |
|   vCluster Platform     |  Helm Chart  |     5.0.1        |
+-------------------------+--------------+------------------+
```

## GitHub Resources

The YAML outputs are not complete. Have a look at the [GitHub repository](https://github.com/egrosdou01/blog-post-resources/tree/main/sveltos-vcluster-series).

## Prerequisites

1. A Kubernetes cluster
1. Helm and kubectl installed
1. vCluster binary installed (optional)
1. sveltosctl binary installed (optional)

## vCluster - Multi-tenant Setup

Agent grouping is one of the latest features introduced in Sveltos. Since we talk about multi-tenant clusters, vCluster allows us to create and work with multi-tenant environments seamlessly. vCluster powers highly scalable, resilient compute clusters and gives AI cloud providers a self-service platform for offering them to tenants.

### What is vCluster?

vCluster helps teams create isolated clusters that serve as managed Kubernetes clusters. The clusters can be provisioned on existing infrastructure or on bare metal servers and VMs. The advantage of this approach is that every tenant gets a complete Kubernetes API, while the control plane operations remain entirely hidden. This is a notable advantage for teams who do not own large infrastructure and want to keep resources as low as possible while giving teams the ability to create clusters and retain control over the Control Plane operations.

### Why vCluster and vCluster Platform?

vCluster not only enables teams to spin up and down tenant clusters in an easy manner, but also allows them to control every operation via an intuitive Platform. The vCluster Platform is an easy way to manage all clusters them from a central location alongside providing tenant admins with an intuitive UI to perform operations, RBAC, resource quota, cluster lifecycle, etc., is the vCluster Platform. For more information about the vCluster Platform, take a look at the [vCluster official documentation](https://www.vcluster.com/docs/platform/).

### How To Create vCluster Tenants Using Helm?

Let's add the vCluster Helm repository and perform an update.

```bash
$ helm repo add loft https://charts.loft.sh
$ helm repo update
```

The next step is to create the vCluster configuration `values.yaml` file. For more details on vCluster and what advanced deployments look like, check out the [vCluster Series](../2024-12-29-experimenting-with-vCluster-and-multitenancy/vcluster-updates-01.md) created in June 2026. For this demonstration, we enable coredns as a separate component while we expose each tenant cluster via a LoadBalancer service. The `kubeconfig` of each tenant cluster is stored as a secret in the defined namespace. Take a look at lines 20-25.

:::note
Ensure a storage solution is available in your setup to bound the PersistentVolumeClaim for each tenant cluster. The tenant cluster will remain Pending if the claim is not Bound.
:::

```yaml showLineNumbers
controlPlane:
  distro:
    k8s:
      enabled: true
      image:
        repository: "loft-sh/kubernetes"
        tag: "v1.36.8"
      resources:
        limits:
          cpu: 100m
          memory: 256Mi
        requests:
          cpu: 40m
          memory: 64Mi
  # Enable CoreDNS services per tenant cluster
  coredns:
    enabled: true
  statefulSet:
    resources:
      limits:
        ephemeral-storage: 2Gi
        memory: 2Gi
      requests:
        ephemeral-storage: 400Mi
        cpu: 200m
        memory: 256Mi
  service:
    enabled: true
    spec:
      type: LoadBalancer
exportKubeConfig:
  context: bln1-101
  insecure: false
  secret:
    name: bln1-101
    namespace: bln1-101
```

Deploy the Helm chart on the Services cluster. In our setup, many Services cluster exist in different locations. Their purpose is to serve on-demand creation of tenant clusters and services by the end-users.

```bash
$ helm upgrade --install bln1-101 vcluster \
  --namespace bln1-101 \
  --create-namespace \
  --values /Users/egrosdou/Downloads/team-a-edge-1.yaml \
  --repo https://charts.loft.sh \
  --repository-config=''
```

**Validation**

```bash
$ kubectl get pods,svc,secret -n bln1-101
NAME                                                   READY   STATUS    RESTARTS   AGE
pod/bln1-101-0                                         1/1     Running   0          9m5s
pod/coredns-df8c87f55-wg62h-x-kube-system-x-bln1-101   1/1     Running   0          7m57s

NAME                                                                 TYPE           CLUSTER-IP      EXTERNAL-IP    PORT(S)                  AGE
service/bln1-101                                                     LoadBalancer   10.43.185.36    x.x.x.x        443:30457/TCP            9m5s
service/bln1-101-headless                                            ClusterIP      None            <none>         443/TCP                  9m5s
service/bln1-101-node-k3s-sveltos-6107-8687ea-node-pool-e79b-arzzp   ClusterIP      10.43.234.143   <none>         10250/TCP                7m57s
service/kube-dns-x-kube-system-x-bln1-101                            ClusterIP      10.43.170.32    <none>         53/UDP,53/TCP,9153/TCP   7m58s

NAME                                    TYPE                 DATA   AGE
secret/bln1-101                         Opaque               5      7m57s
secret/bln1-101-certs                   Opaque               29     8m8s
secret/sh.helm.release.v1.bln1-101.v1   helm.sh/release.v1   1      9m5s
secret/vc-bln1-101                      Opaque               5      7m57s
secret/vc-config-bln1-101               Opaque               1      9m5s
```

**Collect Kubeconfig**

The next step is to collect the `kubeconfig` for each tenant cluster and save it to a file of our preference. Keep in mind, the tenant clusters are exposed via the LoadBalancer IP address on TCP port 443.

```bash
$ kubectl get secret bln1-101 -n bln1-101 --template={{.data.config}} | base64 -d > team-a.yaml
```

:::note
Ensure the Kube API server listens to the correct LoadBalancer IP address and TCP port 443.
:::

### How To Install the vCluster Platform Using Helm?

A Helm chart is used to install the vCluster Platform. Take a look at the default values and update them based on your needs. The settings below are used for a **development** environment. For a production setup, be mindful of the `insecureSkipVerify` flag and enable TLS verification with a valid TLS certificate.

```yaml
service:
  type: LoadBalancer
# Resources of the loft deployment
resources:
  requests:
    memory: 256Mi
    cpu: 200m
  limits:
    memory: 2Gi
    cpu: "2"
# Only for Development environments. Use your own valid TLS certificates for Production deployments.
insecureSkipVerify: true
```

```bash
$ helm upgrade --install vcluster-platform vcluster-platform \
  --repo https://charts.loft.sh/ \
  --namespace vcluster-platform \
  --create-namespace \
  --version 5.0.1 \
  --values /Users/egrosdou/Downloads/vcluster-platform-values.yaml
```

### How To Register an Existing vCluster With the vCluster Platform?

The registration of standalone tenant clusters with the vCluster Platform is super easy. We just need to authenticate to the Platform, and from there we can register the tenant clusters in dedicated projects. The advantage of having projects makes grouping and permissions easy for different teams who use the Platform. For this demo, we register the tenant clusters in the **default** project.

```bash
$ vcluster platform login https://LB IP Address|Hostname --access-key tcA1 --insecure
```

:::note
The `--insecure` flag is used because we use a self-signed TLS certificate.
:::

```bash
$ vcluster platform add vcluster bln1-101 -n bln1-101 --project default
```

## Introduction to Sveltos Agentless Grouping

In the past, we explored the Sveltos agentless mode installation. In essence, Sveltos can control add-ons and applications across multi-tenant setups, and it leaves no Sveltos footprint in the underlying tenant clusters. All Sveltos logic remains in the management cluster. While this works well with a handful of clusters, with a larger fleet, the number of Deployments and Pods in the management cluster grows with the fleet. [Sveltos Agent Grouping](https://docs.projectsveltos.io/main/getting_started/install/agentless_agent_grouping/) lets one `sveltos-agent` and one `drift-detection-manager` serve several clusters.

:::tip
The Sveltos Agent grouping feature is available with a valid Sveltos license. Contact support@projectsveltos.io to explore license options.
:::

### How does Agent Grouping Work?

Each `sveltos-agent` instance serves only one namespace, so clusters in different namespaces always get separate instances. For the  `drift-detection-manager`, clusters from different shards are not mixed. A new registered Sveltos cluster is placed in the lowest-numbered group that still has room (first fit), and a new group is created only when every existing group is full. Clusters never move between groups. Lowering `--agent-clusters-per-instance` affects only newly registered Sveltos clusters. It does not rebalance existing groups. When the last cluster in a group is removed, that group's Deployment is deleted.

### Agentless Mode Grouping - Installation Details

A Helm chart is used for the Sveltos installation. To find more installation options available, take a look at the official website. By setting the flags `classifierManager.manager.extraArgsAgentMgmtCluster.agent-clusters-per-instance=2` and `addonController.controller.extraArgsAgentMgmtCluster.agent-clusters-per-instance=2`, we create an agent group of size two. That means the `bln1` tenant clusters will be grouped, while the `bln2` tenant clusters will be grouped in another.

```bash
$ helm install projectsveltos projectsveltos/projectsveltos \
    --namespace projectsveltos \
    --create-namespace \
    --version 1.19.0 \
    --set agent.managementCluster=true \
    --set classifierManager.manager.extraArgsAgentMgmtCluster.agent-clusters-per-instance=2 \
    --set addonController.controller.extraArgsAgentMgmtCluster.agent-clusters-per-instance=2
```

**Validation**

```bash
$ kubectl get pods -n projectsveltos
NAME                                        READY   STATUS    RESTARTS   AGE
access-manager-5778bc9794-6nq9f             1/1     Running   0          5m31s
addon-controller-7747f8d758-khq7m           1/1     Running   0          5m31s
classifier-manager-59544d5568-dgjxn         1/1     Running   0          5m31s
event-manager-698ff7dc98-xs6lj              1/1     Running   0          5m31s
hc-manager-6c8d6b59b7-d7zd4                 1/1     Running   0          5m31s
mcp-server-7dd9f49ff7-njcp6                 1/1     Running   0          5m31s
sc-manager-8bb888b5c-jqbwn                  1/1     Running   0          5m31s
shard-controller-65b7b4f754-7rnll           1/1     Running   0          5m31s
sveltos-agent-74963b32-0-75b8f6c878-845n8   1/1     Running   0          17s
techsupport-controller-85b644bc5-f7pjm      1/1     Running   0          5m31s
```

:::note
The error below pops up in the `sveltos-agent` logs if a valid license is not available.
```bash
"one sveltos-agent serving several clusters (--group-config-map) requires a valid Sveltos Enterprise license granting AgentGrouping: no cluster is served until one is found" logger="license-check" feature="AgentGrouping"
```
:::

### Sveltos Tenant Registration

The `sveltosctl` command-line utility is used to register tenant clusters with Sveltos. There is also a [programmatic way](https://docs.projectsveltos.io/main/register/register-cluster/#programmatic-registration) of doing this, and it is pretty useful when CI/CD pipelines are used. For this demo, `bln1-101` and `bln1-201` will receive the label `env=staging` while `bln2-101` and `bln2-201` will get the label `env=prod`. The first group get registered in the `staging` namespace while the second in the `prod` namespace. Both namespaces should exist in the management cluster.

```bash
$ sveltosctl register cluster \
  --namespace=staging \
  --cluster=bln1-101 \
  --kubeconfig=/Users/egrosdou/Downloads/team-a.yaml \
  --labels=env=staging
```

**Validation**

```bash
$ kubectl get sveltosclusters -A --show-labels
NAMESPACE   NAME       READY   VERSION        AGE     SHARD   LABELS
mgmt        mgmt       true    v1.36.7+k3s1   9m46s           projectsveltos.io/k8s-version=v1.36.7,sveltos-agent=present
staging     bln1-101   true    v1.36.8        61s             env=staging,projectsveltos.io/k8s-version=v1.36.8,sveltos-agent=present
staging     bln1-201   true    v1.36.8        47s             env=staging,projectsveltos.io/k8s-version=v1.36.8,sveltos-agent=present
staging     bln2-101   true    v1.36.8        36s             env=prod,projectsveltos.io/k8s-version=v1.36.8,sveltos-agent=present
staging     bln2-201   true    v1.36.8        26s             env=prod,projectsveltos.io/k8s-version=v1.36.8,sveltos-agent=present
```

**Sveltos Agent Grouping Validation**

We expect to see three `sveltos-agent` resources in total. One for the management cluster and two others for the registered clusters in the `staging` and `prod` namespaces. Now, to validate agent grouping, we expect to see the `bln1-101` and `bln1-201` grouped together under one agent. The same goes for the tenant clusters registered in the `prod` namespace.

```bash
$ kubectl get deployments -n projectsveltos | grep -E "sveltos-agent|drift-detection"\n
sveltos-agent-1337be44-0   1/1     1            1           2m1s
sveltos-agent-1337be44-1   1/1     1            1           96s
sveltos-agent-74963b32-0   1/1     1            1           10m
```

```bash
$ kubectl get configmap sveltos-agent-1337be44-0 -n projectsveltos -o jsonpath='{.data.members}'
[{"name":"bln1-101","clusterType":"Sveltos"},{"name":"bln1-201","clusterType":"Sveltos"}]

$ kubectl get configmap sveltos-agent-1337be44-1 -n projectsveltos -o jsonpath='{.data.members}'    
[{"name":"bln2-101","clusterType":"Sveltos"},{"name":"bln2-201","clusterType":"Sveltos"}]
```

### Sveltos Dashboard Installation

With the **v1.19.0** release, the [Sveltos dashboard](https://docs.projectsveltos.io/main/getting_started/optional/dashboard/) includes Cluster Promotion and pipelining view. For that reason, the Sveltos dashboard will be installed in [part 2](./sveltos-vcluster-multitenancy-clusterpromotion.md) of the series; we will take a look at the updated view and what deployments look like.

```bash
$ helm install sveltos-dashboard projectsveltos/sveltos-dashboard \
  -n projectsveltos \
  --version 1.19.0
```

```bash
$ kubectl get pods,svc -n projectsveltos | grep -i dashboard
pod/dashboard-7d86b7b9f-wnfpm                   1/1     Running   0          14s
service/dashboard            ClusterIP   10.43.225.22    <none>        80/TCP    14s
```

## Next Steps

Continue with [part 2](./sveltos-vcluster-multitenancy-clusterpromotion.md) of the series. We will explore how to take the existing setup to the next level and improve deployment updates across our tenant fleet.

## Conclusion

In this part, we laid the foundation for continuing with the Sveltos progressive rollout capabilities. We explored how vCluster enables teams to create multi-tenant environments in a matter of seconds and how the vCluster Platform gives teams a single pane of glass when it comes to the management of a tenant fleet. On top of that, we explored how the Sveltos agent grouping feature works and why it is the right choice for a large fleet. Sveltos agent grouping allows less resource utilisation and better performance of the deployments across the tenant fleet.

## Resources

- [Sveltos Quick Start](https://projectsveltos.io/main/getting_started/install/quick_start/)
- [Sveltos Agent grouping](https://docs.projectsveltos.io/main/getting_started/install/agentless_agent_grouping/#enabling-agent-grouping)
- [Getting Started vCluster](https://www.vcluster.com/docs/vcluster)

## ✉️ Contact

If you have any questions, feel free to get in touch! You can use the `Discussions` option found [here](https://github.com/egrosdou01/blog.grosdouli.dev/discussions) or reach out to me on any of the social media platforms provided. 😊 We look forward to hearing from you!

## 👏 Support this project

Every contribution counts! If you enjoyed this article, check out the [Projectsveltos GitHub repo](https://github.com/projectsveltos). You can [star 🌟 the project](https://github.com/projectsveltos/addon-controller) if you find it helpful.

The GitHub repo is a great resource for getting started with the project. It contains the code, documentation, and many more examples.

Thanks for reading!

## Series Navigation

| Part | Title |
| :--- | :---- |
| [Part 1](./sveltos-vcluster-multitenancy-agent-grouping.md) | Sveltos Agent Grouping for Multi-tenant Setups with vCluster |
| [Part 2](./sveltos-vcluster-multitenancy-clusterpromotion.md) | Sveltos Progressive Rollouts with ClusterPromotion: Managing vCluster Tenants Deployments at Scale |
| Part 3 | Automate vCluster Tenant Clusters with Sveltos Event Framework |
