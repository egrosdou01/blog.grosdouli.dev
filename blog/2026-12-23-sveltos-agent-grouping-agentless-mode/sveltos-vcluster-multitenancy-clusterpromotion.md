---
slug: sveltos-vcluster-progressive-rollouts
title: "Sveltos Progressive Rollouts with ClusterPromotion: Managing vCluster Tenants Deployments at Scale"
authors: [egrosdou01]
date: 2027-01-28
image: ./sveltos_vcluster_demo.png
description: Explore the Sveltos progressive rollout capabilities and how it looks like from the Sveltos dashboard.
tags: [kubernetes,sveltos,day2operations,rke2,vcluster]
keywords: [Sveltos,Day2Operations,RKE2]
---

**Summary**:

In [part 1](./sveltos-vcluster-multitenancy-agent-grouping.md) of the series, we laid the foundation for a multi-tenant setup using a [GitOps approach](https://www.redhat.com/en/topics/devops/what-is-gitops). [vCluster](https://www.vcluster.com/) creates the tenant clusters. [Sveltos](https://docs.projectsveltos.io/latest/getting_started/install/quick_start/) handles add-ons and application deployments across the fleet. Sveltos groups tenant clusters under a specific sveltos-agent. This approach allows us to handle resources on the management cluster based on our fleet. In this part, we use the existing setup and explore how Sveltos progressive rollouts work with `ClusterPromotion`.

<!--truncate-->

## Introduction

In the previous post, we configured the environment to continue our work in this one and talk about Sveltos progressive rollouts. For this demo, we will deploy [Kyverno](https://kyverno.io/) and [cert-manager](https://cert-manager.io/) to the tenant clusters with a [`ClusterPromotion` resource](https://docs.projectsveltos.io/latest/deployment_order/progressive_rollout/). We will rely heavily on tenant cluster labels to control the flow and how applications move between stages. [Sveltos out-of-the-box progressive rollout capability](https://docs.projectsveltos.io/latest/deployment_order/example_rollout_and_progressive_rollout/) allows teams to move an application between different environments in stages, from one version to another. A key part of Svelto's work is simplicity, and as a result, the `ClusterPromotion` resource is very easy to craft and understand. The Sveltos dashboard will be used as a way to detect the status of the progressive rollout of an application.

## GitHub Resources

The YAML outputs are not complete. Have a look at the [GitHub repository](https://github.com/egrosdou01/blog-post-resources/tree/main/sveltos-vcluster-series).

## Prerequisites

Go through [part 1](./sveltos-vcluster-multitenancy-agent-grouping.md) of the series to ensure the setup is already in place. Once done, continue with the upcoming sections.

## Diagram

![title image reading "Sveltos vCluster and ClusterPromotions Diagram"](sveltos_vcluster_demo.png)

The management cluster plays a very important role in our architecture for operating the multi-tenant fleet at scale. It uses a GitOps controller, such as ArgoCD or Flux, to sync resources from Git repositories. Sveltos then deploys addons and applications. Kyverno and cert-manager will be the two main applications we will use. The `env=staging` and `env=prod` are the labels already defined during the tenant cluster registration with Sveltos.

## Sveltos ClusterPromotion Resources

Since we want to perform a Kyverno and cert-manager deployment to our tenant fleet starting with the staging setup, ensuring it is healthy and slowly moving to production systems, we will use a `ClusterPromotion` resource. The difference between a `ClusterProfile` and a `Profile` resource is that the `ClusterPromotion` defines the application to get deployed, but also the stages to deploy it.

For both progressive rollouts, the `maxUpdate=1` configuration is used because we group tenant clusters into two. Meaning, we start with the deployment of one tenant cluster in the `staging` environment; once successful, we continue with the second cluster in the same environment. When both are successful, we continue with the same logic for the `prod` environment. If you want to see how that works, take a look at the [Sveltos progressive rollouts blog](../2026-02-19-sveltos-progressive-rollouts/sveltos-progressive-rollouts-pt1.md).

### Kyverno ClusterPromotion

The YAML below outlines the Kyverno Helm chart to get deployed alongside the rollout stages. The manifest file needs to be applied to the management cluster so Sveltos can detect that a progressive rollout should start.

```yaml showLineNumbers
apiVersion: config.projectsveltos.io/v1beta1
kind: ClusterPromotion
metadata:
  name: kyverno-rollout
spec:
  profileSpec:
    syncMode: Continuous
    maxUpdate: 1
    helmCharts:
    - repositoryURL:    https://kyverno.github.io/kyverno/
      repositoryName:   kyverno
      chartName:        kyverno/kyverno
      chartVersion:     3.10.0
      releaseName:      kyverno-latest
      releaseNamespace: kyverno
      helmChartAction:  Install
  stages:
  - name: staging # Stage 1: Staging environment
    clusterSelector:
      matchLabels:
        env: staging
    trigger:
      auto:
        delay: 1m # Wait 1 minute after successful deployment before promoting
  - name: production # Stage 2: Production environment
    clusterSelector:
      matchLabels:
        env: prod
    trigger:
      auto:
        delay: 1m # Wait 1 minute after successful deployment (optional for final stage)
```

```bash
$ kubectl apply -f clusterpromotion-kyverno.yaml
```

#### Validation

Once the resources are deployed to the management cluster, a `ClusterPromotion` and a `ClusterSummary` resource will be visible. The `ClusterPromotion` resource holds all the information related to the Sveltos progressive rollout around Kyverno while up to four `ClusterSummary` resources. The `ClusterSummary` resources hold the information for each cluster in their own stage.

```bash
$ kubectl get clusterpromotion,clustersummary -A
NAME                                                        AGE
clusterpromotion.config.projectsveltos.io/kyverno-rollout   16s

NAMESPACE   NAME                                                                               AGE   PENDING
staging     clustersummary.config.projectsveltos.io/kyverno-rollout-staging-sveltos-bln1-201   15s  
```

```bash
$ kubectl get clustersummary.config.projectsveltos.io/kyverno-rollout-staging-sveltos-bln1-201 -n staging -o yaml
status:
  dependencies: no dependencies
  featureSummaries:
  - featureID: Helm
    hash: 3RKiCtiPqxibhHpmAMQEyr6bU5dD/BEgZHO0ZI5a5lE=
    lastAppliedTime: "2026-12-29T09:22:56Z"
    referencesRecorded: true
    resourceSummaryDeployed: false
    status: Provisioned
  helmReleaseSummaries:
  - chartName: kyverno/kyverno
    chartVersion: 3.10.0
    releaseName: kyverno-latest
    releaseNamespace: kyverno
    repoURL: https://kyverno.github.io/kyverno/
    repositoryName: kyverno
    status: Managing
    valuesHash: yj0WO6sFU4GCciYUBWjzvvfqrBh869doeOC2Pp5EI1Y=
  lastHandledRequest: "2026-12-29T09:22:35.969834721Z"
```

After a minute or so, we have another `ClusterSummary` resource available.

```bash
$ kubectl get clusterpromotion,clustersummary -A
NAME                                                        AGE
clusterpromotion.config.projectsveltos.io/kyverno-rollout   116s

NAMESPACE   NAME                                                                               AGE    PENDING
staging     clustersummary.config.projectsveltos.io/kyverno-rollout-staging-sveltos-bln1-101   85s    
staging     clustersummary.config.projectsveltos.io/kyverno-rollout-staging-sveltos-bln1-201   115s  
```

Fast forward a few minutes.

```bash
$ kubectl get clusterpromotion,clustersummary -A
NAME                                                        AGE
clusterpromotion.config.projectsveltos.io/kyverno-rollout   3m43s

NAMESPACE   NAME                                                                                  AGE     PENDING
staging     clustersummary.config.projectsveltos.io/kyverno-rollout-production-sveltos-bln2-101   52s     
staging     clustersummary.config.projectsveltos.io/kyverno-rollout-production-sveltos-bln2-201   32s     
staging     clustersummary.config.projectsveltos.io/kyverno-rollout-staging-sveltos-bln1-101      3m12s   
staging     clustersummary.config.projectsveltos.io/kyverno-rollout-staging-sveltos-bln1-201      3m42s   
```

From the following output, is it visible that Kyverno was first deployed successfully to the `staging` environment before continuing to the `prod` environment.

```bash
$ kubectl get clusterpromotion.config.projectsveltos.io/kyverno-rollout  -o yaml
status:
  currentStageName: production
  lastPromotionTime: "2026-12-29T09:25:26Z"
  profileSpecHash: wXUPytUETJqqbLmW1+0z3ObaUaNqjiDvSKG+iDzDI74=
  stages:
  - clusterCounts:
      failed: 0
      matching: 2
      pending: 0
      provisioned: 2
      provisioning: 0
    currentStatusDescription: Successfully provisioned (2026-12-29T09:25:26Z)
    lastStatusCheckTime: "2026-12-29T09:25:26Z"
    lastSuccessfulAppliedTime: "2026-12-29T09:25:26Z"
    lastUpdateReconciledTime: "2026-12-29T09:22:35Z"
    name: staging
  - clusterCounts:
      failed: 0
      matching: 2
      pending: 1
      provisioned: 0
      provisioning: 1
    failureMessage: 0/2 clusters provisioned, 1 provisioning, 1 pending.
    lastStatusCheckTime: "2026-12-29T09:25:26Z"
    lastUpdateReconciledTime: "2026-12-29T09:25:26Z"
    name: production
    pendingClusters:
    - apiVersion: lib.projectsveltos.io/v1beta1
      kind: SveltosCluster
      name: bln2-201
      namespace: staging
    provisioningClusters:
    - apiVersion: lib.projectsveltos.io/v1beta1
      kind: SveltosCluster
      name: bln2-101
      namespace: staging
  stagesHash: 8YJqt9tJ11nMEyOOLrW52BHJ3ouwqCifYDeKEGQMbtw=
```

#### Sveltos Dashboard Kyverno View

Instead of using the command line all the time to query for results, Sveltos **v1.19.0** includes the progressive rollout view in the dashboard. For successful rollouts, the UI is green, but if an error occurs, the dashboard will let users know what went wrong.

**Initial Kyverno View**

![title image reading "Sveltos Kyverno ClusterPromotion Initial View"](kyverno-rollout-01.png)

**Between Stages**

![title image reading "Sveltos Kyverno ClusterPromotion Between Stages"](kyverno-rollout-02.png)

**Final View**

![title image reading "Sveltos Kyverno ClusterPromotion Final View"](kyverno-rollout-03.png)


### cert-manager ClusterPromotion

For the cert-manager deployment, we follow a process similar to the Kyverno setup. This time, however, we deploy the `validateHealths` check in the Helm chart, and the `postDelayHealthChecks` check afterward to control whether the defined `clusterIssuer` resources are available and healthy in the tenant clusters. For the complete manifest, take a look at the [GitHub repository resources](https://github.com/egrosdou01/blog-post-resources/tree/main/sveltos-vcluster-series).

```yaml showLineNumbers
    validateHealths:
    - name: deployment-health
      featureID: Helm
      group: "apps"
      version: "v1"
      kind: "Deployment"
      namespace: cert-manager
      script: |
        function evaluate()
          local hs = {healthy = false, message = "available replicas not matching requested replicas"}
          if obj.status and obj.status.availableReplicas ~= nil and obj.status.availableReplicas == obj.spec.replicas then
            hs.healthy = true
          end
          return hs
        end
```

```yaml showLineNumbers
        postDelayHealthChecks:
        - name: cert-manager-resources-health
          featureID: Resources
          group: "cert-manager.io"
          version: "v1"
          kind: "ClusterIssuer"
          namespace: cert-manager
          script: |
            function evaluate()
              hs = {}
              hs.status = "Degraded"
              hs.message = "Missing Secret or ClusterIssuer not ready"
              local secret = getResource("v1", "Secret", "cert-manager", "cloudflare-api-token")
              local issuerReady = false
              if obj.status and obj.status.conditions then
                for _, cond in ipairs(obj.status.conditions) do
                  if cond.type == "Ready" and cond.status == "True" then
                    issuerReady = true
                    break
                  end
                end
              end
              if secret and issuerReady then
                hs.status = "Healthy"
                hs.message = "ClusterIssuer and Secret are ready"
              end
              return hs
            end
```

Apply the manifest to the management cluster.

```bash
$ kubectl apply -f clusterpromotion-cert-manager.yaml
```

#### Validation

The validation and view of the resources created in the management cluster should look very similar to the Kyverno deployment. The same applies to the Sveltos dashboard view.

```bash
$ kubectl get clusterpromotion,clustersummary -A
NAME                                                                  AGE
clusterpromotion.config.projectsveltos.io/cert-manager-rollout-auto   11s
clusterpromotion.config.projectsveltos.io/kyverno-rollout             11m

NAMESPACE   NAME                                                                                         AGE     PENDING
staging     clustersummary.config.projectsveltos.io/cert-manager-rollout-auto-staging-sveltos-bln1-101   11s     
staging     clustersummary.config.projectsveltos.io/kyverno-rollout-production-sveltos-bln2-101          8m45s   
staging     clustersummary.config.projectsveltos.io/kyverno-rollout-production-sveltos-bln2-201          8m25s   
staging     clustersummary.config.projectsveltos.io/kyverno-rollout-staging-sveltos-bln1-101             11m     
staging     clustersummary.config.projectsveltos.io/kyverno-rollout-staging-sveltos-bln1-201             11m  
```

```bash
$ kubectl get clustersummary.config.projectsveltos.io/cert-manager-rollout-auto-staging-sveltos-bln1-101  -n staging -o yaml

status:
  dependencies: no dependencies
  deployedGVKs:
  - deployedGroupVersionKind:
    - Secret.v1.
    - ClusterIssuer.v1.cert-manager.io
    featureID: Resources
  featureSummaries:
  - featureID: Resources
    hash: 7uulrxN53QOYkqWl1wd423A+4LBVt66nCodOBRltuwo=
    lastAppliedTime: "2026-12-29T09:34:41Z"
    referenceHashes:
    - hash: 7b8bb775
      kind: ConfigMap
      name: cert-manager-rollout-auto-staging-secret-clusterissuer-config
      namespace: default
      source: PolicyRef
    referencesRecorded: true
    resourceSummaryDeployed: false
    status: Provisioned
  - featureID: Helm
    hash: 8ROMK/kT+fqaBBLfPmIpmuwGQKNn2GWashArlfICffc=
    lastAppliedTime: "2026-12-29T09:34:21Z"
    referencesRecorded: true
    resourceSummaryDeployed: false
    status: Provisioned
  helmReleaseSummaries:
  - chartName: jetstack/cert-manager
    chartVersion: v1.19.1
    releaseName: cert-manager
    releaseNamespace: cert-manager
    repoURL: https://charts.jetstack.io
    repositoryName: jetstack
    status: Managing
    valuesHash: qpMaJ/kODnXCi3JbnDsoOru79n6AFA8+GtekbzedUY0=
  lastHandledRequest: "2026-12-29T09:34:00.924575559Z"
```

![title image reading "Sveltos cert-manager ClusterPromotion Final View"](cert-manager-rollout-03.png)

## ClusterPromotion Failed Status

Taking the cert-manager deployment as an example, we validate whether the `ClusterIssuer` and the `cloudflare-api-token` secret are available and Healthy in the tenant cluster. In this case, the Cloudflare API token set in the secret is not valid; thus, the `ClusterIssuer` is not healthy. Since Sveltos has to post-validate the health of specific resources in the tenant cluster before proceeding further, the deployment will fail and stop only at the first tenant cluster in the `staging` environment. The error message can be viewed using the kubectl command line and the Sveltos dashboard.

### kubectl View

```bash
$ kubectl get clusterpromotion.config.projectsveltos.io/cert-manager-rollout-auto -o yaml                                       

status:
  currentStageName: staging
  lastPromotionTime: "2026-12-29T09:34:00Z"
  profileSpecHash: hMkqPWJ3KsnKYlBvbWGEOdqKWfywwZ86zWrf1z5B2J4=
  stages:
  - clusterCounts:
      failed: 1
      matching: 2
      pending: 0
      provisioned: 0
      provisioning: 1
    currentStatusDescription: Awaiting Health Checks to Pass (2026-12-29T09:37:31Z)
    failedClusters:
    - clusterRef:
        apiVersion: lib.projectsveltos.io/v1beta1
        kind: SveltosCluster
        name: bln1-101
        namespace: staging
      failureMessage: 'feature Resources: health check ''cert-manager-resources-health''
        for feature Resources failed: field label not supported: metadata.namespace'
      lastFailureTime: "2026-12-29T09:37:31Z"
    failureMessage: '0/2 clusters provisioned, 1 provisioning, 1 failed (maxFailedClusters:
      0).'
    lastStatusCheckTime: "2026-12-29T09:37:31Z"
    lastSuccessfulAppliedTime: "2026-12-29T09:35:21Z"
    lastUpdateReconciledTime: "2026-12-29T09:34:00Z"
    name: staging
    provisioningClusters:
    - apiVersion: lib.projectsveltos.io/v1beta1
      kind: SveltosCluster
      name: bln1-201
      namespace: staging
  stagesHash: sUzxz/8Y7nIYxTiEid2JUrh5laH4H1xl7Bc3nksUbVM=
```

### Sveltos Dashboard View

![title image reading "Sveltos cert-manager ClusterPromotion Failed View"](cert-manager-rollout-error.png)

## Conclusion

Complete the GitOps deployment story with Sveltos progressive rollouts. Avoid installing extra add-ons or plugins to achieve the same goal. Simplicity is key to success when it comes to operations.

## Next Steps

Continue with part 3 of the series. See how [Sveltos uses the advanced Event Framework](https://docs.projectsveltos.io/latest/events/addon_event_deployment/) and automates the provisioning and deprovisioning of vCluster tenants in a dedicated Services cluster.

## Resources

- [Sveltos Quick Start](https://projectsveltos.io/main/getting_started/install/quick_start/)
- [Sveltos Progressive Rollouts](https://docs.projectsveltos.io/latest/deployment_order/progressive_rollout/)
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
| [Part 1](./sveltos-vcluster-multitenancy-agent-grouping.md) | Sveltos Agent Grouping for Multi-tenant Setups with vCluster |
| [Part 2](./sveltos-vcluster-multitenancy-clusterpromotion.md) | Sveltos Progressive Rollouts with ClusterPromotion: Managing vCluster Tenants Deployments at Scale |
| Part 3 | Automate vCluster Tenant Clusters with Sveltos Event Framework |
