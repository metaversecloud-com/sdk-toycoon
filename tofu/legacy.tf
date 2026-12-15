# ── ECS-era resources (legacy) ───────────────────────────────────────────────
#
# What this workspace created before the shared module: the
# "sdk-toycoon-task-bucket" grant on the ECS task roles in each prod account
# and the dev IRSA role "sdk-apps-dev-toycoon0-irsa" and the Topia prod IRSA role "sdk-apps-prod-toycoon0-irsa".
# Kept at their old addresses and unchanged, so the ECS tasks and the pods
# still using them keep working while the new set (iam.tf) takes over.
# Remove this file once the ServiceAccounts use the new roles and SDK ECS is
# gone from these accounts (EXP-556).

locals {
  legacy_ecs_task_roles = {
    topia_prod  = "topia-prod-toycoon0-task"
    stride_prod = "stride-prod-toycoon0-task"
    sspace_prod = "sspace-prod-toycoon0-task"
  }
}

resource "aws_iam_policy" "topia_prod_task_bucket" {
  name        = "sdk-toycoon-task-bucket"
  description = "Read/write access to sdk-toycoon for the toycoon0 ECS task"
  policy      = data.aws_iam_policy_document.bucket_rw["toycoon0"].json
}

data "aws_eks_cluster" "topia_prod" {
  name = var.eks_prod.topia_prod.cluster_name
}

data "aws_iam_policy_document" "topia_prod_irsa_assume" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = ["arn:aws:iam::${var.accounts.topia_prod}:oidc-provider/${replace(data.aws_eks_cluster.topia_prod.identity[0].oidc[0].issuer, "https://", "")}"]
    }

    condition {
      test     = "StringEquals"
      variable = "${replace(data.aws_eks_cluster.topia_prod.identity[0].oidc[0].issuer, "https://", "")}:sub"
      values   = ["system:serviceaccount:sdk-apps-prod:toycoon0-sa"]
    }

    condition {
      test     = "StringEquals"
      variable = "${replace(data.aws_eks_cluster.topia_prod.identity[0].oidc[0].issuer, "https://", "")}:aud"
      values   = ["sts.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "topia_prod_irsa" {
  name               = "sdk-apps-prod-toycoon0-irsa"
  description        = "IRSA role for sdk-apps-prod/toycoon0-sa on topia-prod-sdk"
  assume_role_policy = data.aws_iam_policy_document.topia_prod_irsa_assume.json
}

resource "aws_iam_role_policy_attachment" "topia_prod_irsa_bucket" {
  role       = aws_iam_role.topia_prod_irsa.name
  policy_arn = aws_iam_policy.topia_prod_task_bucket.arn
}

resource "aws_iam_policy" "stride_prod_task_bucket" {
  provider = aws.stride_prod

  name        = "sdk-toycoon-task-bucket"
  description = "Read/write access to sdk-toycoon for the toycoon0 ECS task"
  policy      = data.aws_iam_policy_document.bucket_rw["toycoon0"].json
}

resource "aws_iam_role_policy_attachment" "stride_prod_task_bucket" {
  provider = aws.stride_prod

  role       = local.legacy_ecs_task_roles.stride_prod
  policy_arn = aws_iam_policy.stride_prod_task_bucket.arn
}

resource "aws_iam_policy" "sspace_prod_task_bucket" {
  provider = aws.sspace_prod

  name        = "sdk-toycoon-task-bucket"
  description = "Read/write access to sdk-toycoon for the toycoon0 ECS task"
  policy      = data.aws_iam_policy_document.bucket_rw["toycoon0"].json
}

resource "aws_iam_role_policy_attachment" "sspace_prod_task_bucket" {
  provider = aws.sspace_prod

  role       = local.legacy_ecs_task_roles.sspace_prod
  policy_arn = aws_iam_policy.sspace_prod_task_bucket.arn
}

data "aws_iam_policy_document" "legacy_dev_irsa_assume" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [local.dev_oidc_provider_arn]
    }

    condition {
      test     = "StringEquals"
      variable = "${local.dev_oidc_host}:sub"
      values   = ["system:serviceaccount:sdk-apps-dev:toycoon0-sa"]
    }

    condition {
      test     = "StringEquals"
      variable = "${local.dev_oidc_host}:aud"
      values   = ["sts.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "dev_irsa" {
  provider = aws.dev

  name               = "sdk-apps-dev-toycoon0-irsa"
  description        = "IRSA role for sdk-apps-dev/toycoon0-sa on Topia-dev-SDK-Apps"
  assume_role_policy = data.aws_iam_policy_document.legacy_dev_irsa_assume.json
}

resource "aws_iam_policy" "dev_irsa_bucket" {
  provider = aws.dev

  name        = "sdk-toycoon-dev-bucket"
  description = "Read/write access to sdk-toycoon for the dev pod"
  policy      = data.aws_iam_policy_document.bucket_rw["toycoon0"].json
}

resource "aws_iam_role_policy_attachment" "dev_irsa_bucket" {
  provider = aws.dev

  role       = aws_iam_role.dev_irsa.name
  policy_arn = aws_iam_policy.dev_irsa_bucket.arn
}
