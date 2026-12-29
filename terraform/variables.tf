variable "project_name" {
  description = "Project name used for resource naming and tags."
  type        = string
  default     = "globaltest"
}

variable "rate_limit_per_ip" {
  description = "Tests one IP address may start per day. Each country in a run is one test. The site promises this number: search the frontend for \"tests a day\"."
  type        = number
  default     = 12
}

variable "rate_limit_per_range" {
  description = "Tests one network range (IPv4 /24, IPv6 /48) may start per day."
  type        = number
  default     = 12
}

variable "rate_limit_global" {
  description = "Tests everyone combined may start per day. This is what caps the bill."
  type        = number
  default     = 50
}

variable "rate_limit_pro_monthly" {
  description = "Tests one Pro user may start per billing month (from the day they paid to the same day next month). Each country in a run is one test."
  type        = number
  default     = 1000
}

variable "live_sessions_pro_monthly" {
  description = "Live browsing sessions one Pro user may start per billing month. Each lasts at most 5 minutes."
  type        = number
  default     = 12
}

variable "live_relay_url" {
  description = "The live browsing relay both ends connect to (frontend/worker/live.js)."
  type        = string
  default     = "wss://testglobally.com/api/live/connect"
}

variable "clerk_issuer" {
  description = "Clerk Frontend API URL: the issuer of session tokens. Development and production instances differ."
  type        = string
  default     = "https://clerk.testglobally.com"
}

variable "clerk_authorized_parties" {
  description = "Site origins allowed to send Clerk session tokens."
  type        = list(string)
  default     = ["https://testglobally.com"]
}

variable "site_url" {
  description = "Where Stripe sends people back to after checkout or billing, when the request doesn't say which allowed site it came from."
  type        = string
  default     = "https://testglobally.com"
}

variable "stripe_price_id" {
  description = "The Stripe price of the monthly Pro plan. Test and live mode have different IDs."
  type        = string
  default     = "price_1UgNDrRtcMJnr6T0uhXTjaPK"
}

variable "budget_alert_email" {
  description = "Where to send the daily AWS budget alert. Left empty, no budget is created."
  type        = string
  default     = ""
}

variable "daily_budget_usd" {
  description = "Daily AWS spend that triggers the budget alert."
  type        = string
  default     = "5"
}

variable "environment" {
  description = "Environment name (e.g. dev, prod)."
  type        = string
  default     = "dev"
}

variable "regions" {
  description = "AWS region code for each GlobalTest testing location."
  type = object({
    uk          = string
    us          = string
    germany     = string
    australia   = string
    ireland     = string
    india       = string
    brazil      = string
    canada      = string
    france      = string
    sweden      = string
    japan       = string
    southkorea  = string
    singapore   = string
    switzerland = string
    italy       = string
    spain       = string
    southafrica = string
    hongkong    = string
    taiwan      = string
    indonesia   = string
    malaysia    = string
    thailand    = string
    newzealand  = string
    mexico      = string
    chile       = string
  })
  default = {
    uk          = "eu-west-2"
    us          = "us-east-1"
    germany     = "eu-central-1"
    australia   = "ap-southeast-2"
    ireland     = "eu-west-1"
    india       = "ap-south-1"
    brazil      = "sa-east-1"
    canada      = "ca-central-1"
    france      = "eu-west-3"
    sweden      = "eu-north-1"
    japan       = "ap-northeast-1"
    southkorea  = "ap-northeast-2"
    singapore   = "ap-southeast-1"
    switzerland = "eu-central-2"
    italy       = "eu-south-1"
    spain       = "eu-south-2"
    southafrica = "af-south-1"
    hongkong    = "ap-east-1"
    taiwan      = "ap-east-2"
    indonesia   = "ap-southeast-3"
    malaysia    = "ap-southeast-5"
    thailand    = "ap-southeast-7"
    newzealand  = "ap-southeast-6"
    mexico      = "mx-central-1"
    chile       = "sa-west-1"
  }
}

variable "vpc_cidrs" {
  description = "VPC CIDR block for each region (kept distinct so they never overlap)."
  type = object({
    uk          = string
    us          = string
    germany     = string
    australia   = string
    ireland     = string
    india       = string
    brazil      = string
    canada      = string
    france      = string
    sweden      = string
    japan       = string
    southkorea  = string
    singapore   = string
    switzerland = string
    italy       = string
    spain       = string
    southafrica = string
    hongkong    = string
    taiwan      = string
    indonesia   = string
    malaysia    = string
    thailand    = string
    newzealand  = string
    mexico      = string
    chile       = string
  })
  default = {
    uk          = "10.10.0.0/16"
    us          = "10.20.0.0/16"
    germany     = "10.30.0.0/16"
    australia   = "10.40.0.0/16"
    ireland     = "10.50.0.0/16"
    india       = "10.70.0.0/16"
    brazil      = "10.80.0.0/16"
    canada      = "10.90.0.0/16"
    france      = "10.100.0.0/16"
    sweden      = "10.110.0.0/16"
    japan       = "10.120.0.0/16"
    southkorea  = "10.130.0.0/16"
    singapore   = "10.140.0.0/16"
    switzerland = "10.60.0.0/16"
    italy       = "10.150.0.0/16"
    spain       = "10.160.0.0/16"
    southafrica = "10.170.0.0/16"
    hongkong    = "10.190.0.0/16"
    taiwan      = "10.200.0.0/16"
    indonesia   = "10.210.0.0/16"
    malaysia    = "10.220.0.0/16"
    thailand    = "10.230.0.0/16"
    newzealand  = "10.240.0.0/16"
    mexico      = "10.250.0.0/16"
    chile       = "10.180.0.0/16"
  }
}

variable "tags" {
  description = "Common tags applied to all resources."
  type        = map(string)
  default = {
    Project   = "globaltest"
    ManagedBy = "terraform"
  }
}
