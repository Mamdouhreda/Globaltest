# ---------------------------------------------------------------------------
# One region = one instantiation of the ecs-region module. Adding a new
# testing region later (e.g. Japan) means adding another block like these
# seven, not copying the underlying VPC/ECS/ECR/IAM resources.
# ---------------------------------------------------------------------------

module "uk" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.uk
  }

  region_name              = "uk"
  aws_region               = var.regions.uk
  vpc_cidr                 = var.vpc_cidrs.uk
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "us" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.us
  }

  region_name              = "us"
  aws_region               = var.regions.us
  vpc_cidr                 = var.vpc_cidrs.us
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "germany" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.germany
  }

  region_name              = "germany"
  aws_region               = var.regions.germany
  vpc_cidr                 = var.vpc_cidrs.germany
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "australia" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.australia
  }

  region_name              = "australia"
  aws_region               = var.regions.australia
  vpc_cidr                 = var.vpc_cidrs.australia
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "ireland" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.ireland
  }

  region_name              = "ireland"
  aws_region               = var.regions.ireland
  vpc_cidr                 = var.vpc_cidrs.ireland
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "india" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.india
  }

  region_name              = "india"
  aws_region               = var.regions.india
  vpc_cidr                 = var.vpc_cidrs.india
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "brazil" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.brazil
  }

  region_name              = "brazil"
  aws_region               = var.regions.brazil
  vpc_cidr                 = var.vpc_cidrs.brazil
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "canada" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.canada
  }

  region_name              = "canada"
  aws_region               = var.regions.canada
  vpc_cidr                 = var.vpc_cidrs.canada
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "france" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.france
  }

  region_name              = "france"
  aws_region               = var.regions.france
  vpc_cidr                 = var.vpc_cidrs.france
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "sweden" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.sweden
  }

  region_name              = "sweden"
  aws_region               = var.regions.sweden
  vpc_cidr                 = var.vpc_cidrs.sweden
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "japan" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.japan
  }

  region_name              = "japan"
  aws_region               = var.regions.japan
  vpc_cidr                 = var.vpc_cidrs.japan
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "southkorea" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.southkorea
  }

  region_name              = "southkorea"
  aws_region               = var.regions.southkorea
  vpc_cidr                 = var.vpc_cidrs.southkorea
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "singapore" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.singapore
  }

  region_name              = "singapore"
  aws_region               = var.regions.singapore
  vpc_cidr                 = var.vpc_cidrs.singapore
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

module "switzerland" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.switzerland
  }

  region_name              = "switzerland"
  aws_region               = var.regions.switzerland
  vpc_cidr                 = var.vpc_cidrs.switzerland
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}
module "italy" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.italy
  }

  region_name              = "italy"
  aws_region               = var.regions.italy
  vpc_cidr                 = var.vpc_cidrs.italy
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}
module "spain" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.spain
  }

  region_name              = "spain"
  aws_region               = var.regions.spain
  vpc_cidr                 = var.vpc_cidrs.spain
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}
module "southafrica" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.southafrica
  }

  region_name              = "southafrica"
  aws_region               = var.regions.southafrica
  vpc_cidr                 = var.vpc_cidrs.southafrica
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}
module "hongkong" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.hongkong
  }

  region_name              = "hongkong"
  aws_region               = var.regions.hongkong
  vpc_cidr                 = var.vpc_cidrs.hongkong
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}
module "taiwan" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.taiwan
  }

  region_name              = "taiwan"
  aws_region               = var.regions.taiwan
  vpc_cidr                 = var.vpc_cidrs.taiwan
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}
module "indonesia" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.indonesia
  }

  region_name              = "indonesia"
  aws_region               = var.regions.indonesia
  vpc_cidr                 = var.vpc_cidrs.indonesia
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}
module "malaysia" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.malaysia
  }

  region_name              = "malaysia"
  aws_region               = var.regions.malaysia
  vpc_cidr                 = var.vpc_cidrs.malaysia
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}
module "thailand" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.thailand
  }

  region_name              = "thailand"
  aws_region               = var.regions.thailand
  vpc_cidr                 = var.vpc_cidrs.thailand
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}
module "newzealand" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.newzealand
  }

  region_name              = "newzealand"
  aws_region               = var.regions.newzealand
  vpc_cidr                 = var.vpc_cidrs.newzealand
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}
module "mexico" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.mexico
  }

  region_name              = "mexico"
  aws_region               = var.regions.mexico
  vpc_cidr                 = var.vpc_cidrs.mexico
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}
module "chile" {
  source = "./modules/ecs-region"
  providers = {
    aws = aws.chile
  }

  region_name              = "chile"
  aws_region               = var.regions.chile
  vpc_cidr                 = var.vpc_cidrs.chile
  project_name             = var.project_name
  environment              = var.environment
  browser_tester_image_tag = local.browser_tester_image_tag
  results_bucket_arn       = aws_s3_bucket.results.arn
  tags                     = var.tags
}

# ---------------------------------------------------------------------------
# Backend (control plane). Runs as a Lambda function packaged as a container
# image, behind an API Gateway HTTP API — not ECS/Fargate. An always-on
# Fargate service would cost ~$12.66/month just sitting idle (smallest task
# size + the mandatory public-IP charge, since there's no load balancer);
# Lambda actually scales to zero, matching the $0-idle design used
# everywhere else in this project. Single control-plane instance, not one
# per region, so it lives directly here rather than inside the ecs-region
# module — created once, in us-east-1.
# ---------------------------------------------------------------------------

data "aws_caller_identity" "current" {
  provider = aws.us
}

resource "aws_ecr_repository" "backend" {
  provider             = aws.us
  name                 = "${var.project_name}-backend"
  image_tag_mutability = "MUTABLE"
  image_scanning_configuration {
    scan_on_push = false
  }

  tags = var.tags
}

# Explicitly grants Lambda pull access to the backend image, scoped to this
# specific function. AWS's console/control-plane can auto-add an equivalent
# policy at function-create time for admin-level callers, but leaving that
# implicit means it's undeclared in Terraform state — so it's declared here
# instead.
# Every deploy pushes a new image tagged with its commit, so without this the
# old ones pile up and are billed. Two are kept: the newest, and one before it
# in case a deploy pushes an image but fails before switching to it. ECR runs
# the rule by itself, within a day of a push.
resource "aws_ecr_lifecycle_policy" "backend" {
  provider   = aws.us
  repository = aws_ecr_repository.backend.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the 2 newest images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 2
      }
      action = { type = "expire" }
    }]
  })
}

resource "aws_ecr_repository_policy" "backend" {
  provider   = aws.us
  repository = aws_ecr_repository.backend.name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "LambdaECRImageRetrievalPolicy"
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer"]
      Condition = {
        StringEquals = {
          "aws:sourceArn" = "arn:aws:lambda:${var.regions.us}:${data.aws_caller_identity.current.account_id}:function:${var.project_name}-backend"
        }
      }
    }]
  })
}

# Trust policy for the backend's Lambda execution role: only the Lambda
# service is allowed to assume it.
data "aws_iam_policy_document" "backend_assume_role" {
  provider = aws.us

  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

# Lambda has one execution role, not ECS's split "task execution" (pull
# image, write logs) vs "task" (app permissions) — both collapse into this
# single role.
resource "aws_iam_role" "backend_lambda" {
  provider           = aws.us
  name               = "${var.project_name}-backend-lambda"
  assume_role_policy = data.aws_iam_policy_document.backend_assume_role.json

  tags = var.tags
}

# AWS-managed logging permissions — the Lambda equivalent of ECS's
# AmazonECSTaskExecutionRolePolicy attachment.
resource "aws_iam_role_policy_attachment" "backend_lambda_basic" {
  provider   = aws.us
  role       = aws_iam_role.backend_lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# Same application-level permissions the backend has always needed to
# actually trigger browser-tester tasks — unchanged logic, just now on a
# single Lambda role instead of split across two ECS-style roles.
data "aws_iam_policy_document" "backend_task_permissions" {
  provider = aws.us

  # Launch a browser-tester task in any of the testing regions. Scoped by
  # family name rather than a specific revision ARN, since the task
  # definitions themselves don't exist yet (added in a later phase).
  statement {
    actions = ["ecs:RunTask"]
    resources = [
      "arn:aws:ecs:${var.regions.uk}:*:task-definition/${var.project_name}-uk-browser-tester:*",
      "arn:aws:ecs:${var.regions.us}:*:task-definition/${var.project_name}-us-browser-tester:*",
      "arn:aws:ecs:${var.regions.germany}:*:task-definition/${var.project_name}-germany-browser-tester:*",
      "arn:aws:ecs:${var.regions.australia}:*:task-definition/${var.project_name}-australia-browser-tester:*",
      "arn:aws:ecs:${var.regions.ireland}:*:task-definition/${var.project_name}-ireland-browser-tester:*",
      "arn:aws:ecs:${var.regions.india}:*:task-definition/${var.project_name}-india-browser-tester:*",
      "arn:aws:ecs:${var.regions.brazil}:*:task-definition/${var.project_name}-brazil-browser-tester:*",
      "arn:aws:ecs:${var.regions.canada}:*:task-definition/${var.project_name}-canada-browser-tester:*",
      "arn:aws:ecs:${var.regions.france}:*:task-definition/${var.project_name}-france-browser-tester:*",
      "arn:aws:ecs:${var.regions.sweden}:*:task-definition/${var.project_name}-sweden-browser-tester:*",
      "arn:aws:ecs:${var.regions.japan}:*:task-definition/${var.project_name}-japan-browser-tester:*",
      "arn:aws:ecs:${var.regions.southkorea}:*:task-definition/${var.project_name}-southkorea-browser-tester:*",
      "arn:aws:ecs:${var.regions.singapore}:*:task-definition/${var.project_name}-singapore-browser-tester:*",
      "arn:aws:ecs:${var.regions.switzerland}:*:task-definition/${var.project_name}-switzerland-browser-tester:*",
      "arn:aws:ecs:${var.regions.italy}:*:task-definition/${var.project_name}-italy-browser-tester:*",
      "arn:aws:ecs:${var.regions.spain}:*:task-definition/${var.project_name}-spain-browser-tester:*",
      "arn:aws:ecs:${var.regions.southafrica}:*:task-definition/${var.project_name}-southafrica-browser-tester:*",
      "arn:aws:ecs:${var.regions.hongkong}:*:task-definition/${var.project_name}-hongkong-browser-tester:*",
      "arn:aws:ecs:${var.regions.taiwan}:*:task-definition/${var.project_name}-taiwan-browser-tester:*",
      "arn:aws:ecs:${var.regions.indonesia}:*:task-definition/${var.project_name}-indonesia-browser-tester:*",
      "arn:aws:ecs:${var.regions.malaysia}:*:task-definition/${var.project_name}-malaysia-browser-tester:*",
      "arn:aws:ecs:${var.regions.thailand}:*:task-definition/${var.project_name}-thailand-browser-tester:*",
      "arn:aws:ecs:${var.regions.newzealand}:*:task-definition/${var.project_name}-newzealand-browser-tester:*",
      "arn:aws:ecs:${var.regions.mexico}:*:task-definition/${var.project_name}-mexico-browser-tester:*",
      "arn:aws:ecs:${var.regions.chile}:*:task-definition/${var.project_name}-chile-browser-tester:*",
    ]
  }

  # ECS does not support resource-level scoping for DescribeTasks/StopTask
  # by cluster or task-definition ARN, so this is necessarily "*" — it only
  # grants visibility into task status, not the ability to launch anything.
  statement {
    actions   = ["ecs:DescribeTasks", "ecs:StopTask"]
    resources = ["*"]
  }

  statement {
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.results.arn}/results/*"]
  }

  # UpdateItem counts tests; GetItem shows a Pro user's monthly usage on the
  # account page. PutItem and DeleteItem take and free a Pro user's one live
  # session at a time (backend/live.go).
  statement {
    actions   = ["dynamodb:GetItem", "dynamodb:UpdateItem", "dynamodb:PutItem", "dynamodb:DeleteItem"]
    resources = [aws_dynamodb_table.rate_limits.arn]
  }

  # Who has Pro: read on every test, written by the Stripe webhook.
  statement {
    actions   = ["dynamodb:GetItem", "dynamodb:UpdateItem"]
    resources = [aws_dynamodb_table.users.arn]
  }

  # Without ListBucket, S3 answers a missing key with 403 instead of 404,
  # which would make "task not finished yet" indistinguishable from a real
  # permissions failure.
  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.results.arn]

    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values   = ["results/*"]
    }
  }

  # RunTask requires the caller to be allowed to hand ECS the execution/task
  # roles named in the task definition — without this, RunTask fails even
  # with ecs:RunTask granted above.
  statement {
    actions = ["iam:PassRole"]
    resources = [
      module.uk.task_execution_role_arn,
      module.uk.task_role_arn,
      module.us.task_execution_role_arn,
      module.us.task_role_arn,
      module.germany.task_execution_role_arn,
      module.germany.task_role_arn,
      module.australia.task_execution_role_arn,
      module.australia.task_role_arn,
      module.ireland.task_execution_role_arn,
      module.ireland.task_role_arn,
      module.india.task_execution_role_arn,
      module.india.task_role_arn,
      module.brazil.task_execution_role_arn,
      module.canada.task_execution_role_arn,
      module.france.task_execution_role_arn,
      module.sweden.task_execution_role_arn,
      module.japan.task_execution_role_arn,
      module.southkorea.task_execution_role_arn,
      module.singapore.task_execution_role_arn,
      module.switzerland.task_execution_role_arn,
      module.italy.task_execution_role_arn,
      module.spain.task_execution_role_arn,
      module.southafrica.task_execution_role_arn,
      module.hongkong.task_execution_role_arn,
      module.taiwan.task_execution_role_arn,
      module.indonesia.task_execution_role_arn,
      module.malaysia.task_execution_role_arn,
      module.thailand.task_execution_role_arn,
      module.newzealand.task_execution_role_arn,
      module.mexico.task_execution_role_arn,
      module.chile.task_execution_role_arn,
      module.brazil.task_role_arn,
      module.canada.task_role_arn,
      module.france.task_role_arn,
      module.sweden.task_role_arn,
      module.japan.task_role_arn,
      module.southkorea.task_role_arn,
      module.singapore.task_role_arn,
      module.switzerland.task_role_arn,
      module.italy.task_role_arn,
      module.spain.task_role_arn,
      module.southafrica.task_role_arn,
      module.hongkong.task_role_arn,
      module.taiwan.task_role_arn,
      module.indonesia.task_role_arn,
      module.malaysia.task_role_arn,
      module.thailand.task_role_arn,
      module.newzealand.task_role_arn,
      module.mexico.task_role_arn,
      module.chile.task_role_arn,
    ]
  }
}

resource "aws_iam_role_policy" "backend_lambda" {
  provider = aws.us
  name     = "${var.project_name}-backend-lambda-permissions"
  role     = aws_iam_role.backend_lambda.id
  policy   = data.aws_iam_policy_document.backend_task_permissions.json
}

# The function itself. package_type = "Image" requires image_uri to already
# resolve to a real digest in ECR at apply time — unlike an ECS task
# definition, this can't reference a not-yet-pushed tag. Small/short-lived
# on purpose: this just calls one AWS API (ecs:RunTask) and returns.
resource "aws_lambda_function" "backend" {
  provider      = aws.us
  function_name = "${var.project_name}-backend"
  role          = aws_iam_role.backend_lambda.arn
  package_type  = "Image"
  image_uri     = "${aws_ecr_repository.backend.repository_url}:${local.backend_image_tag}"
  timeout       = 10
  memory_size   = 128
  architectures = ["arm64"]

  # Per-region Fargate settings fargate.go's loadRegionConfigs() reads at
  # cold start.
  environment {
    variables = {
      # One "aws-region;subnets;security-group" value per country (see
      # backend/fargate.go). Lambda allows 4 KB of variables in all.
      FARGATE_UK          = "${var.regions.uk};${join(",", module.uk.public_subnet_ids)};${module.uk.security_group_id}"
      FARGATE_US          = "${var.regions.us};${join(",", module.us.public_subnet_ids)};${module.us.security_group_id}"
      FARGATE_GERMANY     = "${var.regions.germany};${join(",", module.germany.public_subnet_ids)};${module.germany.security_group_id}"
      FARGATE_AUSTRALIA   = "${var.regions.australia};${join(",", module.australia.public_subnet_ids)};${module.australia.security_group_id}"
      FARGATE_IRELAND     = "${var.regions.ireland};${join(",", module.ireland.public_subnet_ids)};${module.ireland.security_group_id}"
      FARGATE_INDIA       = "${var.regions.india};${join(",", module.india.public_subnet_ids)};${module.india.security_group_id}"
      FARGATE_BRAZIL      = "${var.regions.brazil};${join(",", module.brazil.public_subnet_ids)};${module.brazil.security_group_id}"
      FARGATE_CANADA      = "${var.regions.canada};${join(",", module.canada.public_subnet_ids)};${module.canada.security_group_id}"
      FARGATE_FRANCE      = "${var.regions.france};${join(",", module.france.public_subnet_ids)};${module.france.security_group_id}"
      FARGATE_SWEDEN      = "${var.regions.sweden};${join(",", module.sweden.public_subnet_ids)};${module.sweden.security_group_id}"
      FARGATE_JAPAN       = "${var.regions.japan};${join(",", module.japan.public_subnet_ids)};${module.japan.security_group_id}"
      FARGATE_SOUTHKOREA  = "${var.regions.southkorea};${join(",", module.southkorea.public_subnet_ids)};${module.southkorea.security_group_id}"
      FARGATE_SINGAPORE   = "${var.regions.singapore};${join(",", module.singapore.public_subnet_ids)};${module.singapore.security_group_id}"
      FARGATE_SWITZERLAND = "${var.regions.switzerland};${join(",", module.switzerland.public_subnet_ids)};${module.switzerland.security_group_id}"
      FARGATE_ITALY       = "${var.regions.italy};${join(",", module.italy.public_subnet_ids)};${module.italy.security_group_id}"
      FARGATE_SPAIN       = "${var.regions.spain};${join(",", module.spain.public_subnet_ids)};${module.spain.security_group_id}"
      FARGATE_SOUTHAFRICA = "${var.regions.southafrica};${join(",", module.southafrica.public_subnet_ids)};${module.southafrica.security_group_id}"
      FARGATE_HONGKONG    = "${var.regions.hongkong};${join(",", module.hongkong.public_subnet_ids)};${module.hongkong.security_group_id}"
      FARGATE_TAIWAN      = "${var.regions.taiwan};${join(",", module.taiwan.public_subnet_ids)};${module.taiwan.security_group_id}"
      FARGATE_INDONESIA   = "${var.regions.indonesia};${join(",", module.indonesia.public_subnet_ids)};${module.indonesia.security_group_id}"
      FARGATE_MALAYSIA    = "${var.regions.malaysia};${join(",", module.malaysia.public_subnet_ids)};${module.malaysia.security_group_id}"
      FARGATE_THAILAND    = "${var.regions.thailand};${join(",", module.thailand.public_subnet_ids)};${module.thailand.security_group_id}"
      FARGATE_NEWZEALAND  = "${var.regions.newzealand};${join(",", module.newzealand.public_subnet_ids)};${module.newzealand.security_group_id}"
      FARGATE_MEXICO      = "${var.regions.mexico};${join(",", module.mexico.public_subnet_ids)};${module.mexico.security_group_id}"
      FARGATE_CHILE       = "${var.regions.chile};${join(",", module.chile.public_subnet_ids)};${module.chile.security_group_id}"
      FARGATE_NAME_PREFIX = var.project_name

      RESULTS_BUCKET        = aws_s3_bucket.results.id
      RESULTS_BUCKET_REGION = var.regions.us

      RATE_LIMIT_TABLE     = aws_dynamodb_table.rate_limits.name
      RATE_LIMIT_PER_IP    = var.rate_limit_per_ip
      RATE_LIMIT_PER_RANGE = var.rate_limit_per_range
      RATE_LIMIT_GLOBAL    = var.rate_limit_global
      TURNSTILE_SECRET_KEY = data.aws_ssm_parameter.turnstile_secret_key.value

      # Accounts (Clerk) and Pro (Stripe); see backend/auth.go and billing.go.
      USERS_TABLE              = aws_dynamodb_table.users.name
      RATE_LIMIT_PRO_MONTHLY   = var.rate_limit_pro_monthly
      CLERK_ISSUER             = var.clerk_issuer
      CLERK_AUTHORIZED_PARTIES = join(",", var.clerk_authorized_parties)
      SITE_URL                 = var.site_url
      STRIPE_PRICE_ID          = var.stripe_price_id
      STRIPE_SECRET_KEY        = data.aws_ssm_parameter.stripe_secret_key.value
      STRIPE_WEBHOOK_SECRET    = data.aws_ssm_parameter.stripe_webhook_secret.value

      # Live browsing (backend/live.go). LIVE_SECRET is the same value as the
      # Worker's LIVE_SECRET secret.
      LIVE_SECRET               = data.aws_ssm_parameter.live_secret.value
      LIVE_RELAY_URL            = var.live_relay_url
      LIVE_SESSIONS_PRO_MONTHLY = var.live_sessions_pro_monthly
    }
  }

  depends_on = [
    aws_ecr_repository_policy.backend,
    aws_iam_role_policy_attachment.backend_lambda_basic,
    aws_iam_role_policy.backend_lambda,
  ]

  # CI (.github/workflows/deploy.yml) updates the function's image on every
  # push; Terraform only owns the function's shape, not which image runs.
  lifecycle {
    ignore_changes = [image_uri]
  }

  tags = var.tags
}

# The function's own logs (request lines and the URLs tested). Lambda made
# this group itself on first run with no expiry; Terraform takes it over so
# logs are deleted after 30 days, as the Privacy Policy says.
import {
  to = aws_cloudwatch_log_group.backend_lambda
  id = "/aws/lambda/${var.project_name}-backend"
}

resource "aws_cloudwatch_log_group" "backend_lambda" {
  provider          = aws.us
  name              = "/aws/lambda/${var.project_name}-backend"
  retention_in_days = 30

  tags = var.tags
}

# HTTP API, not REST API — cheaper ($1/million requests vs $3.50/million)
# and all this needs is a single proxy route.
resource "aws_apigatewayv2_api" "backend" {
  provider      = aws.us
  name          = "${var.project_name}-backend"
  protocol_type = "HTTP"

  tags = var.tags
}

resource "aws_apigatewayv2_integration" "backend" {
  provider               = aws.us
  api_id                 = aws_apigatewayv2_api.backend.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.backend.invoke_arn
  payload_format_version = "2.0"
}

# A single catch-all route: the Go http.ServeMux inside the Lambda already
# does the real routing (POST /url vs /), so there's no need to duplicate
# that as separate API Gateway routes.
resource "aws_apigatewayv2_route" "backend" {
  provider  = aws.us
  api_id    = aws_apigatewayv2_api.backend.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.backend.id}"
}

# Routes to the same Lambda as the catch-all. It exists so starting a test,
# which costs money, can be throttled harder than /result polling.
resource "aws_apigatewayv2_route" "backend_start_test" {
  provider  = aws.us
  api_id    = aws_apigatewayv2_api.backend.id
  route_key = "POST /url"
  target    = "integrations/${aws_apigatewayv2_integration.backend.id}"
}

# Access logs so there's a record of who hit the API (source IP, route,
# status). Short retention keeps storage cost at effectively $0.
resource "aws_cloudwatch_log_group" "backend_apigw_access" {
  provider          = aws.us
  name              = "/aws/apigateway/${var.project_name}-backend-access"
  retention_in_days = 7

  tags = var.tags
}

resource "aws_apigatewayv2_stage" "backend" {
  provider    = aws.us
  api_id      = aws_apigatewayv2_api.backend.id
  name        = "$default"
  auto_deploy = true

  # Flood guards, shared by all visitors; the per-visitor limits are in
  # backend/ratelimit.go. Each country being tested polls every 3s, so the
  # default leaves room for a few dozen tests running at once.
  default_route_settings {
    throttling_rate_limit  = 50
    throttling_burst_limit = 100
  }

  route_settings {
    route_key              = aws_apigatewayv2_route.backend_start_test.route_key
    throttling_rate_limit  = 5
    throttling_burst_limit = 20
  }

  access_log_settings {
    destination_arn = aws_cloudwatch_log_group.backend_apigw_access.arn
    format = jsonencode({
      requestId      = "$context.requestId"
      requestTime    = "$context.requestTime"
      sourceIp       = "$context.identity.sourceIp"
      userAgent      = "$context.identity.userAgent"
      httpMethod     = "$context.httpMethod"
      path           = "$context.path"
      status         = "$context.status"
      responseLength = "$context.responseLength"
      latencyMs      = "$context.responseLatency"
    })
  }

  tags = var.tags
}

resource "aws_lambda_permission" "backend_apigw" {
  provider      = aws.us
  statement_id  = "AllowAPIGatewayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.backend.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.backend.execution_arn}/*/*"
}

# ---------------------------------------------------------------------------
# Frontend. Plain S3 static website hosting for now (HTTP only, on the
# bucket's s3-website endpoint) — no CloudFront yet, so no HTTPS/custom
# domain/CDN caching. Single instance, not per-region, so it lives here
# alongside the backend control plane rather than in the ecs-region module.
# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# Daily test counters for backend/ratelimit.go. On-demand so an idle table
# costs $0, unlike Redis; rows delete themselves through TTL.
# ---------------------------------------------------------------------------
resource "aws_dynamodb_table" "rate_limits" {
  provider     = aws.us
  name         = "${var.project_name}-rate-limits"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }

  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }

  tags = var.tags
}

# One row per signed-in user who has started a Pro checkout: their Stripe
# customer and subscription status, keyed by Clerk user ID. No TTL: this is
# the record of who has paid.
resource "aws_dynamodb_table" "users" {
  provider     = aws.us
  name         = "${var.project_name}-users"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }

  point_in_time_recovery {
    enabled = true
  }

  tags = var.tags
}

# Emails when a day's actual AWS spend passes the limit. Budgets are free.
resource "aws_budgets_budget" "daily" {
  provider     = aws.us
  count        = var.budget_alert_email == "" ? 0 : 1
  name         = "${var.project_name}-daily"
  budget_type  = "COST"
  limit_amount = var.daily_budget_usd
  limit_unit   = "USD"
  time_unit    = "DAILY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_alert_email]
  }
}

# ---------------------------------------------------------------------------
# Test results (screenshots + result JSON). Private; written by the
# browser-tester tasks, read by the backend Lambda. Objects expire after a
# day so storage stays ~$0.
# ---------------------------------------------------------------------------

resource "aws_s3_bucket" "results" {
  provider      = aws.us
  bucket        = "${var.project_name}-results"
  force_destroy = true

  tags = var.tags
}

resource "aws_s3_bucket_public_access_block" "results" {
  provider                = aws.us
  bucket                  = aws_s3_bucket.results.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "results" {
  provider = aws.us
  bucket   = aws_s3_bucket.results.id

  rule {
    id     = "expire-results"
    status = "Enabled"

    filter {
      prefix = "results/"
    }

    expiration {
      days = 1
    }
  }
}
