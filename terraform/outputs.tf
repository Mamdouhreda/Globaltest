output "uk" {
  description = "UK region infrastructure outputs."
  value = {
    cluster_name        = module.uk.cluster_name
    cluster_arn         = module.uk.cluster_arn
    vpc_id              = module.uk.vpc_id
    public_subnet_ids   = module.uk.public_subnet_ids
    security_group_id   = module.uk.security_group_id
    ecr_repository_url  = module.uk.ecr_repository_url
    task_execution_role = module.uk.task_execution_role_arn
    task_role           = module.uk.task_role_arn
  }
}

output "us" {
  description = "US region infrastructure outputs."
  value = {
    cluster_name        = module.us.cluster_name
    cluster_arn         = module.us.cluster_arn
    vpc_id              = module.us.vpc_id
    public_subnet_ids   = module.us.public_subnet_ids
    security_group_id   = module.us.security_group_id
    ecr_repository_url  = module.us.ecr_repository_url
    task_execution_role = module.us.task_execution_role_arn
    task_role           = module.us.task_role_arn
  }
}

output "germany" {
  description = "Germany region infrastructure outputs."
  value = {
    cluster_name        = module.germany.cluster_name
    cluster_arn         = module.germany.cluster_arn
    vpc_id              = module.germany.vpc_id
    public_subnet_ids   = module.germany.public_subnet_ids
    security_group_id   = module.germany.security_group_id
    ecr_repository_url  = module.germany.ecr_repository_url
    task_execution_role = module.germany.task_execution_role_arn
    task_role           = module.germany.task_role_arn
  }
}

output "australia" {
  description = "Australia region infrastructure outputs."
  value = {
    cluster_name        = module.australia.cluster_name
    cluster_arn         = module.australia.cluster_arn
    vpc_id              = module.australia.vpc_id
    public_subnet_ids   = module.australia.public_subnet_ids
    security_group_id   = module.australia.security_group_id
    ecr_repository_url  = module.australia.ecr_repository_url
    task_execution_role = module.australia.task_execution_role_arn
    task_role           = module.australia.task_role_arn
  }
}

output "ireland" {
  description = "Ireland region infrastructure outputs."
  value = {
    cluster_name        = module.ireland.cluster_name
    cluster_arn         = module.ireland.cluster_arn
    vpc_id              = module.ireland.vpc_id
    public_subnet_ids   = module.ireland.public_subnet_ids
    security_group_id   = module.ireland.security_group_id
    ecr_repository_url  = module.ireland.ecr_repository_url
    task_execution_role = module.ireland.task_execution_role_arn
    task_role           = module.ireland.task_role_arn
  }
}

output "india" {
  description = "India region infrastructure outputs."
  value = {
    cluster_name        = module.india.cluster_name
    cluster_arn         = module.india.cluster_arn
    vpc_id              = module.india.vpc_id
    public_subnet_ids   = module.india.public_subnet_ids
    security_group_id   = module.india.security_group_id
    ecr_repository_url  = module.india.ecr_repository_url
    task_execution_role = module.india.task_execution_role_arn
    task_role           = module.india.task_role_arn
  }
}

output "brazil" {
  description = "Brazil region infrastructure outputs."
  value = {
    cluster_name        = module.brazil.cluster_name
    cluster_arn         = module.brazil.cluster_arn
    vpc_id              = module.brazil.vpc_id
    public_subnet_ids   = module.brazil.public_subnet_ids
    security_group_id   = module.brazil.security_group_id
    ecr_repository_url  = module.brazil.ecr_repository_url
    task_execution_role = module.brazil.task_execution_role_arn
    task_role           = module.brazil.task_role_arn
  }
}

output "canada" {
  description = "Canada region infrastructure outputs."
  value = {
    cluster_name        = module.canada.cluster_name
    cluster_arn         = module.canada.cluster_arn
    vpc_id              = module.canada.vpc_id
    public_subnet_ids   = module.canada.public_subnet_ids
    security_group_id   = module.canada.security_group_id
    ecr_repository_url  = module.canada.ecr_repository_url
    task_execution_role = module.canada.task_execution_role_arn
    task_role           = module.canada.task_role_arn
  }
}

output "france" {
  description = "France region infrastructure outputs."
  value = {
    cluster_name        = module.france.cluster_name
    cluster_arn         = module.france.cluster_arn
    vpc_id              = module.france.vpc_id
    public_subnet_ids   = module.france.public_subnet_ids
    security_group_id   = module.france.security_group_id
    ecr_repository_url  = module.france.ecr_repository_url
    task_execution_role = module.france.task_execution_role_arn
    task_role           = module.france.task_role_arn
  }
}

output "sweden" {
  description = "Sweden region infrastructure outputs."
  value = {
    cluster_name        = module.sweden.cluster_name
    cluster_arn         = module.sweden.cluster_arn
    vpc_id              = module.sweden.vpc_id
    public_subnet_ids   = module.sweden.public_subnet_ids
    security_group_id   = module.sweden.security_group_id
    ecr_repository_url  = module.sweden.ecr_repository_url
    task_execution_role = module.sweden.task_execution_role_arn
    task_role           = module.sweden.task_role_arn
  }
}

output "japan" {
  description = "Japan region infrastructure outputs."
  value = {
    cluster_name        = module.japan.cluster_name
    cluster_arn         = module.japan.cluster_arn
    vpc_id              = module.japan.vpc_id
    public_subnet_ids   = module.japan.public_subnet_ids
    security_group_id   = module.japan.security_group_id
    ecr_repository_url  = module.japan.ecr_repository_url
    task_execution_role = module.japan.task_execution_role_arn
    task_role           = module.japan.task_role_arn
  }
}

output "southkorea" {
  description = "South Korea region infrastructure outputs."
  value = {
    cluster_name        = module.southkorea.cluster_name
    cluster_arn         = module.southkorea.cluster_arn
    vpc_id              = module.southkorea.vpc_id
    public_subnet_ids   = module.southkorea.public_subnet_ids
    security_group_id   = module.southkorea.security_group_id
    ecr_repository_url  = module.southkorea.ecr_repository_url
    task_execution_role = module.southkorea.task_execution_role_arn
    task_role           = module.southkorea.task_role_arn
  }
}

output "singapore" {
  description = "Singapore region infrastructure outputs."
  value = {
    cluster_name        = module.singapore.cluster_name
    cluster_arn         = module.singapore.cluster_arn
    vpc_id              = module.singapore.vpc_id
    public_subnet_ids   = module.singapore.public_subnet_ids
    security_group_id   = module.singapore.security_group_id
    ecr_repository_url  = module.singapore.ecr_repository_url
    task_execution_role = module.singapore.task_execution_role_arn
    task_role           = module.singapore.task_role_arn
  }
}

output "switzerland" {
  description = "Switzerland region infrastructure outputs."
  value = {
    cluster_name        = module.switzerland.cluster_name
    cluster_arn         = module.switzerland.cluster_arn
    vpc_id              = module.switzerland.vpc_id
    public_subnet_ids   = module.switzerland.public_subnet_ids
    security_group_id   = module.switzerland.security_group_id
    ecr_repository_url  = module.switzerland.ecr_repository_url
    task_execution_role = module.switzerland.task_execution_role_arn
    task_role           = module.switzerland.task_role_arn
  }
}
output "italy" {
  description = "Italy region infrastructure outputs."
  value = {
    cluster_name        = module.italy.cluster_name
    cluster_arn         = module.italy.cluster_arn
    vpc_id              = module.italy.vpc_id
    public_subnet_ids   = module.italy.public_subnet_ids
    security_group_id   = module.italy.security_group_id
    ecr_repository_url  = module.italy.ecr_repository_url
    task_execution_role = module.italy.task_execution_role_arn
    task_role           = module.italy.task_role_arn
  }
}
output "spain" {
  description = "Spain region infrastructure outputs."
  value = {
    cluster_name        = module.spain.cluster_name
    cluster_arn         = module.spain.cluster_arn
    vpc_id              = module.spain.vpc_id
    public_subnet_ids   = module.spain.public_subnet_ids
    security_group_id   = module.spain.security_group_id
    ecr_repository_url  = module.spain.ecr_repository_url
    task_execution_role = module.spain.task_execution_role_arn
    task_role           = module.spain.task_role_arn
  }
}
output "southafrica" {
  description = "South Africa region infrastructure outputs."
  value = {
    cluster_name        = module.southafrica.cluster_name
    cluster_arn         = module.southafrica.cluster_arn
    vpc_id              = module.southafrica.vpc_id
    public_subnet_ids   = module.southafrica.public_subnet_ids
    security_group_id   = module.southafrica.security_group_id
    ecr_repository_url  = module.southafrica.ecr_repository_url
    task_execution_role = module.southafrica.task_execution_role_arn
    task_role           = module.southafrica.task_role_arn
  }
}
output "hongkong" {
  description = "Hong Kong region infrastructure outputs."
  value = {
    cluster_name        = module.hongkong.cluster_name
    cluster_arn         = module.hongkong.cluster_arn
    vpc_id              = module.hongkong.vpc_id
    public_subnet_ids   = module.hongkong.public_subnet_ids
    security_group_id   = module.hongkong.security_group_id
    ecr_repository_url  = module.hongkong.ecr_repository_url
    task_execution_role = module.hongkong.task_execution_role_arn
    task_role           = module.hongkong.task_role_arn
  }
}
output "taiwan" {
  description = "Taiwan region infrastructure outputs."
  value = {
    cluster_name        = module.taiwan.cluster_name
    cluster_arn         = module.taiwan.cluster_arn
    vpc_id              = module.taiwan.vpc_id
    public_subnet_ids   = module.taiwan.public_subnet_ids
    security_group_id   = module.taiwan.security_group_id
    ecr_repository_url  = module.taiwan.ecr_repository_url
    task_execution_role = module.taiwan.task_execution_role_arn
    task_role           = module.taiwan.task_role_arn
  }
}
output "indonesia" {
  description = "Indonesia region infrastructure outputs."
  value = {
    cluster_name        = module.indonesia.cluster_name
    cluster_arn         = module.indonesia.cluster_arn
    vpc_id              = module.indonesia.vpc_id
    public_subnet_ids   = module.indonesia.public_subnet_ids
    security_group_id   = module.indonesia.security_group_id
    ecr_repository_url  = module.indonesia.ecr_repository_url
    task_execution_role = module.indonesia.task_execution_role_arn
    task_role           = module.indonesia.task_role_arn
  }
}
output "malaysia" {
  description = "Malaysia region infrastructure outputs."
  value = {
    cluster_name        = module.malaysia.cluster_name
    cluster_arn         = module.malaysia.cluster_arn
    vpc_id              = module.malaysia.vpc_id
    public_subnet_ids   = module.malaysia.public_subnet_ids
    security_group_id   = module.malaysia.security_group_id
    ecr_repository_url  = module.malaysia.ecr_repository_url
    task_execution_role = module.malaysia.task_execution_role_arn
    task_role           = module.malaysia.task_role_arn
  }
}
output "thailand" {
  description = "Thailand region infrastructure outputs."
  value = {
    cluster_name        = module.thailand.cluster_name
    cluster_arn         = module.thailand.cluster_arn
    vpc_id              = module.thailand.vpc_id
    public_subnet_ids   = module.thailand.public_subnet_ids
    security_group_id   = module.thailand.security_group_id
    ecr_repository_url  = module.thailand.ecr_repository_url
    task_execution_role = module.thailand.task_execution_role_arn
    task_role           = module.thailand.task_role_arn
  }
}
output "newzealand" {
  description = "New Zealand region infrastructure outputs."
  value = {
    cluster_name        = module.newzealand.cluster_name
    cluster_arn         = module.newzealand.cluster_arn
    vpc_id              = module.newzealand.vpc_id
    public_subnet_ids   = module.newzealand.public_subnet_ids
    security_group_id   = module.newzealand.security_group_id
    ecr_repository_url  = module.newzealand.ecr_repository_url
    task_execution_role = module.newzealand.task_execution_role_arn
    task_role           = module.newzealand.task_role_arn
  }
}
output "mexico" {
  description = "Mexico region infrastructure outputs."
  value = {
    cluster_name        = module.mexico.cluster_name
    cluster_arn         = module.mexico.cluster_arn
    vpc_id              = module.mexico.vpc_id
    public_subnet_ids   = module.mexico.public_subnet_ids
    security_group_id   = module.mexico.security_group_id
    ecr_repository_url  = module.mexico.ecr_repository_url
    task_execution_role = module.mexico.task_execution_role_arn
    task_role           = module.mexico.task_role_arn
  }
}

output "chile" {
  description = "Chile region infrastructure outputs."
  value = {
    cluster_name        = module.chile.cluster_name
    cluster_arn         = module.chile.cluster_arn
    vpc_id              = module.chile.vpc_id
    public_subnet_ids   = module.chile.public_subnet_ids
    security_group_id   = module.chile.security_group_id
    ecr_repository_url  = module.chile.ecr_repository_url
    task_execution_role = module.chile.task_execution_role_arn
    task_role           = module.chile.task_role_arn
  }
}

output "backend" {
  description = "Backend control-plane (Lambda) infrastructure outputs."
  value = {
    ecr_repository_url = aws_ecr_repository.backend.repository_url
    lambda_role        = aws_iam_role.backend_lambda.arn
    invoke_url         = aws_apigatewayv2_stage.backend.invoke_url
  }
}
