provider "aws" {
  alias  = "uk"
  region = var.regions.uk
}

provider "aws" {
  alias  = "us"
  region = var.regions.us
}

provider "aws" {
  alias  = "germany"
  region = var.regions.germany
}

provider "aws" {
  alias  = "australia"
  region = var.regions.australia
}

provider "aws" {
  alias  = "ireland"
  region = var.regions.ireland
}

provider "aws" {
  alias  = "india"
  region = var.regions.india
}

provider "aws" {
  alias  = "brazil"
  region = var.regions.brazil
}

provider "aws" {
  alias  = "canada"
  region = var.regions.canada
}

provider "aws" {
  alias  = "france"
  region = var.regions.france
}

provider "aws" {
  alias  = "sweden"
  region = var.regions.sweden
}

provider "aws" {
  alias  = "japan"
  region = var.regions.japan
}

provider "aws" {
  alias  = "southkorea"
  region = var.regions.southkorea
}

provider "aws" {
  alias  = "singapore"
  region = var.regions.singapore
}

provider "aws" {
  alias  = "switzerland"
  region = var.regions.switzerland
}
provider "aws" {
  alias  = "italy"
  region = var.regions.italy
}
provider "aws" {
  alias  = "spain"
  region = var.regions.spain
}
provider "aws" {
  alias  = "southafrica"
  region = var.regions.southafrica
}
provider "aws" {
  alias  = "hongkong"
  region = var.regions.hongkong
}
provider "aws" {
  alias  = "taiwan"
  region = var.regions.taiwan
}
provider "aws" {
  alias  = "indonesia"
  region = var.regions.indonesia
}
provider "aws" {
  alias  = "malaysia"
  region = var.regions.malaysia
}
provider "aws" {
  alias  = "thailand"
  region = var.regions.thailand
}
provider "aws" {
  alias  = "newzealand"
  region = var.regions.newzealand

  # Provider 5.x predates Auckland (ap-southeast-6) and rejects its name.
  skip_region_validation = true
}
provider "aws" {
  alias  = "mexico"
  region = var.regions.mexico
}
provider "aws" {
  alias  = "chile"
  region = var.regions.chile

  # Provider 5.x predates Santiago (sa-west-1) and rejects its name.
  skip_region_validation = true
}
