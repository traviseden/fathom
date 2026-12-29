import type { Example } from "../../src/gallery.ts"

export default {
  name: "Kubernetes",
  summary:
    "Follow kubectl apply through the API server, the controllers and the scheduler to the kubelet that starts the containers. Then see how Services find Pods, how disks are attached, how access is checked, and what happens when a node dies. Notes link to the source they describe.",
  tagline: "Kubernetes 1.39.0-alpha.0, from kubectl apply to running containers, networking and storage.",
  href: "examples/kubernetes/",
  root: "apps/website/examples/kubernetes/fathom.mmd",
  source: { label: "Kubernetes source", href: "https://github.com/kubernetes/kubernetes/tree/61b3841fb8" },
  reviewed: false,
  starts: [
    { label: "What happens after kubectl apply", trail: "kubectl" },
    { label: "How a controller notices a change", trail: "controllers/informer" },
    { label: "How the scheduler picks a node", trail: "scheduler/pick" },
    { label: "How the kubelet starts a pod", trail: "kubelet/runtime" },
    { label: "What happens when a node dies", trail: "controllers/nodes" },
    { label: "How traffic to a Service reaches a pod", trail: "proxy/kernel" },
  ],
} satisfies Example
