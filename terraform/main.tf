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
  # account page.
  statement {
    actions   = ["dynamodb:GetItem", "dynamodb:UpdateItem"]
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
      module.brazil.task_role_arn,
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
      FARGATE_UK_AWS_REGION          = var.regions.uk
      FARGATE_UK_CLUSTER_ARN         = module.uk.cluster_arn
      FARGATE_UK_SUBNET_IDS          = join(",", module.uk.public_subnet_ids)
      FARGATE_UK_SECURITY_GROUP_ID   = module.uk.security_group_id
      FARGATE_UK_TASK_DEFINITION_ARN = module.uk.task_definition_family

      FARGATE_US_AWS_REGION          = var.regions.us
      FARGATE_US_CLUSTER_ARN         = module.us.cluster_arn
      FARGATE_US_SUBNET_IDS          = join(",", module.us.public_subnet_ids)
      FARGATE_US_SECURITY_GROUP_ID   = module.us.security_group_id
      FARGATE_US_TASK_DEFINITION_ARN = module.us.task_definition_family

      FARGATE_GERMANY_AWS_REGION          = var.regions.germany
      FARGATE_GERMANY_CLUSTER_ARN         = module.germany.cluster_arn
      FARGATE_GERMANY_SUBNET_IDS          = join(",", module.germany.public_subnet_ids)
      FARGATE_GERMANY_SECURITY_GROUP_ID   = module.germany.security_group_id
      FARGATE_GERMANY_TASK_DEFINITION_ARN = module.germany.task_definition_family

      FARGATE_AUSTRALIA_AWS_REGION          = var.regions.australia
      FARGATE_AUSTRALIA_CLUSTER_ARN         = module.australia.cluster_arn
      FARGATE_AUSTRALIA_SUBNET_IDS          = join(",", module.australia.public_subnet_ids)
      FARGATE_AUSTRALIA_SECURITY_GROUP_ID   = module.australia.security_group_id
      FARGATE_AUSTRALIA_TASK_DEFINITION_ARN = module.australia.task_definition_family

      FARGATE_IRELAND_AWS_REGION          = var.regions.ireland
      FARGATE_IRELAND_CLUSTER_ARN         = module.ireland.cluster_arn
      FARGATE_IRELAND_SUBNET_IDS          = join(",", module.ireland.public_subnet_ids)
      FARGATE_IRELAND_SECURITY_GROUP_ID   = module.ireland.security_group_id
      FARGATE_IRELAND_TASK_DEFINITION_ARN = module.ireland.task_definition_family

      FARGATE_INDIA_AWS_REGION          = var.regions.india
      FARGATE_INDIA_CLUSTER_ARN         = module.india.cluster_arn
      FARGATE_INDIA_SUBNET_IDS          = join(",", module.india.public_subnet_ids)
      FARGATE_INDIA_SECURITY_GROUP_ID   = module.india.security_group_id
      FARGATE_INDIA_TASK_DEFINITION_ARN = module.india.task_definition_family

      FARGATE_BRAZIL_AWS_REGION          = var.regions.brazil
      FARGATE_BRAZIL_CLUSTER_ARN         = module.brazil.cluster_arn
      FARGATE_BRAZIL_SUBNET_IDS          = join(",", module.brazil.public_subnet_ids)
      FARGATE_BRAZIL_SECURITY_GROUP_ID   = module.brazil.security_group_id
      FARGATE_BRAZIL_TASK_DEFINITION_ARN = module.brazil.task_definition_family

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

resource "aws_s3_bucket" "frontend" {
  provider      = aws.us
  bucket        = "${var.project_name}-frontend"
  force_destroy = true

  tags = var.tags
}

# Static website hosting mode (not the default private-bucket behavior):
# serves index.html for "/" and, since this is a single-page app with no
# server-side routing, also falls back to index.html on 404s so client-side
# routes don't break on a direct load/refresh.
resource "aws_s3_bucket_website_configuration" "frontend" {
  provider = aws.us
  bucket   = aws_s3_bucket.frontend.id

  index_document {
    suffix = "index.html"
  }

  error_document {
    key = "index.html"
  }
}

# Website hosting requires the objects to be publicly readable; this opens
# that up at the bucket level so the policy below can actually grant it.
resource "aws_s3_bucket_public_access_block" "frontend" {
  provider = aws.us
  bucket   = aws_s3_bucket.frontend.id

  block_public_acls       = false
  block_public_policy     = false
  ignore_public_acls      = false
  restrict_public_buckets = false
}

resource "aws_s3_bucket_policy" "frontend" {
  provider   = aws.us
  bucket     = aws_s3_bucket.frontend.id
  depends_on = [aws_s3_bucket_public_access_block.frontend]

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "PublicReadGetObject"
      Effect    = "Allow"
      Principal = "*"
      Action    = "s3:GetObject"
      Resource  = "${aws_s3_bucket.frontend.arn}/*"
    }]
  })
}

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
