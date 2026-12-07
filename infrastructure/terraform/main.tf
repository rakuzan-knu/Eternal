terraform {
  required_version = ">= 1.10.0"

  backend "s3" {
    bucket                      = "eternal-terraform-state"
    key                         = "prod/terraform.tfstate"
    region                      = "auto"
    use_lockfile                = true
    skip_credentials_validation = true
    skip_metadata_api_check     = true
    skip_region_validation      = true
    skip_requesting_account_id  = true
    skip_s3_checksum            = true
    use_path_style              = true
  }

  required_providers {
    vercel = {
      source  = "vercel/vercel"
      version = "~> 5.30"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.0"
    }
  }
}

provider "vercel" {
  api_token = var.vercel_api_token
}

provider "cloudflare" {
  api_token = var.cloudflare_api_token
}

resource "vercel_project" "social_network_frontend" {
  count     = var.vercel_api_token != "dummy_vercel_token" && var.vercel_api_token != "dummy_token" && var.vercel_api_token != "" ? 1 : 0
  name      = var.app_name
  framework = "vite"

  git_repository = {
    type = "github"
    repo = var.github_repository
  }
}

resource "vercel_project_environment_variable" "vite_api_url" {
  count      = var.vercel_api_token != "dummy_vercel_token" && var.vercel_api_token != "dummy_token" && var.vercel_api_token != "" ? 1 : 0
  project_id = vercel_project.social_network_frontend[0].id
  key        = "VITE_API_URL"
  value      = var.api_url
  target     = ["production", "preview", "development"]
}
