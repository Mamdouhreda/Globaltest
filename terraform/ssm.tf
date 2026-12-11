# ---------------------------------------------------------------------------
# Values that used to live in the gitignored terraform.tfvars, now kept in
# SSM Parameter Store (standard tier: free) so a fresh clone on any machine
# can plan/apply with nothing but AWS credentials.
#
# Created by hand, not by Terraform, so the secret never has to appear in
# this repo:
#   aws ssm put-parameter --region us-east-1 --type SecureString \
#     --name /globaltest/turnstile-secret-key --value '<secret>'
#
# The two image tags are written by .github/workflows/deploy.yml after each
# successful deploy. Terraform ignores image changes on the Lambda and task
# definitions (CI owns which image runs), so these only matter when one of
# those resources is created or replaced: it then starts on the image that
# is actually live, not a stale one.
# ---------------------------------------------------------------------------

data "aws_ssm_parameter" "turnstile_secret_key" {
  provider = aws.us
  name     = "/${var.project_name}/turnstile-secret-key"
}

# Stripe's secret API key (sk_test_... or sk_live_...) and the signing secret
# of the webhook endpoint (whsec_...), created by hand the same way.
data "aws_ssm_parameter" "stripe_secret_key" {
  provider = aws.us
  name     = "/${var.project_name}/stripe-secret-key"
}

data "aws_ssm_parameter" "stripe_webhook_secret" {
  provider = aws.us
  name     = "/${var.project_name}/stripe-webhook-secret"
}

# Signs live browsing tokens (backend/live.go). The Worker holds the same
# value as its LIVE_SECRET secret, so the two must be set together:
#   secret=$(openssl rand -hex 32)
#   aws ssm put-parameter --region us-east-1 --type SecureString \
#     --name /globaltest/live-secret --value "$secret"
#   echo "$secret" | npx wrangler secret put LIVE_SECRET   # in frontend/
data "aws_ssm_parameter" "live_secret" {
  provider = aws.us
  name     = "/${var.project_name}/live-secret"
}

data "aws_ssm_parameter" "backend_image_tag" {
  provider = aws.us
  name     = "/${var.project_name}/backend-image-tag"
}

data "aws_ssm_parameter" "browser_tester_image_tag" {
  provider = aws.us
  name     = "/${var.project_name}/browser-tester-image-tag"
}

locals {
  backend_image_tag        = nonsensitive(data.aws_ssm_parameter.backend_image_tag.value)
  browser_tester_image_tag = nonsensitive(data.aws_ssm_parameter.browser_tester_image_tag.value)
}
