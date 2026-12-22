package main

import (
	"context"
	"fmt"
	"maps"
	"os"
	"slices"
	"strconv"
	"strings"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/ecs"
	"github.com/aws/aws-sdk-go-v2/service/ecs/types"
)

// regionConfig holds everything RunTask needs for one GlobalTest testing
// region. Values are read from environment variables rather than hardcoded,
// since they only exist once `terraform apply` has created the
// infrastructure — see terraform/outputs.tf for where these values come from.
type regionConfig struct {
	country           string // the testing region's own name, like "japan"
	awsRegion         string
	clusterARN        string // the cluster's name or ARN
	subnetIDs         []string
	securityGroupID   string
	taskDefinitionARN string // the family or ARN
}

const browserTesterContainerName = "browser-tester"

// testingRegions lists every supported testing region. Each needs a matching
// FARGATE_<REGION> environment variable (see terraform/main.tf).
var testingRegions = []string{"uk", "us", "germany", "australia", "ireland", "india", "brazil",
	"canada", "france", "sweden", "japan", "southkorea", "singapore",
	"switzerland", "italy", "spain", "southafrica", "hongkong", "taiwan",
	"indonesia", "malaysia", "thailand", "newzealand", "mexico", "chile"}

// loadRegionConfigs reads per-region Fargate settings from environment
// variables, one per supported testing region:
// FARGATE_<REGION>="aws-region;subnet,subnet;security-group". The cluster and
// task definition names follow from FARGATE_NAME_PREFIX, as the Terraform
// module names them, which keeps the variables within Lambda's 4 KB. A region
// whose variable is missing or malformed is left out.
func loadRegionConfigs() map[string]regionConfig {
	configs := make(map[string]regionConfig, len(testingRegions))
	namePrefix := os.Getenv("FARGATE_NAME_PREFIX")

	for _, region := range testingRegions {
		parts := strings.Split(os.Getenv("FARGATE_"+strings.ToUpper(region)), ";")
		if len(parts) != 3 {
			continue
		}
		name := namePrefix + "-" + region
		configs[region] = regionConfig{
			country:           region,
			awsRegion:         parts[0],
			clusterARN:        name + "-cluster",
			subnetIDs:         splitCommaList(parts[1]),
			securityGroupID:   parts[2],
			taskDefinitionARN: name + "-browser-tester",
		}
	}

	return configs
}

func splitCommaList(value string) []string {
	if value == "" {
		return nil
	}
	parts := strings.Split(value, ",")
	for i, part := range parts {
		parts[i] = strings.TrimSpace(part)
	}
	return parts
}

// runBrowserTestTask launches one on-demand Fargate task that runs the
// browser-tester container against targetURL in the given region. It
// returns the started task's ARN without waiting for the task to finish.
func runBrowserTestTask(ctx context.Context, cfg regionConfig, targetURL, testID string, recordVideo bool) (string, error) {
	return runTask(ctx, cfg, targetURL, map[string]string{
		"TEST_ID":               testID,
		"RESULTS_BUCKET":        os.Getenv("RESULTS_BUCKET"),
		"RESULTS_BUCKET_REGION": os.Getenv("RESULTS_BUCKET_REGION"),
		"RECORD_VIDEO":          strconv.FormatBool(recordVideo),
	})
}

// runTask starts browser-tester in the region on targetURL, with env added
// to its settings, and returns the task's ARN.
func runTask(ctx context.Context, cfg regionConfig, targetURL string, env map[string]string) (string, error) {
	awsCfg, err := config.LoadDefaultConfig(ctx, config.WithRegion(cfg.awsRegion))
	if err != nil {
		return "", fmt.Errorf("load AWS config: %w", err)
	}

	client := ecs.NewFromConfig(awsCfg)

	environment := []types.KeyValuePair{
		{Name: aws.String("TARGET_URL"), Value: aws.String(targetURL)},
		// The browser takes this country's language and time zone.
		{Name: aws.String("COUNTRY"), Value: aws.String(cfg.country)},
	}
	for _, name := range slices.Sorted(maps.Keys(env)) {
		environment = append(environment, types.KeyValuePair{Name: aws.String(name), Value: aws.String(env[name])})
	}

	output, err := client.RunTask(ctx, &ecs.RunTaskInput{
		Cluster:        aws.String(cfg.clusterARN),
		TaskDefinition: aws.String(cfg.taskDefinitionARN),
		LaunchType:     types.LaunchTypeFargate,
		Count:          aws.Int32(1),
		NetworkConfiguration: &types.NetworkConfiguration{
			AwsvpcConfiguration: &types.AwsVpcConfiguration{
				Subnets:        cfg.subnetIDs,
				SecurityGroups: []string{cfg.securityGroupID},
				AssignPublicIp: types.AssignPublicIpEnabled,
			},
		},
		Overrides: &types.TaskOverride{
			ContainerOverrides: []types.ContainerOverride{
				{
					Name:        aws.String(browserTesterContainerName),
					Environment: environment,
				},
			},
		},
	})
	if err != nil {
		return "", fmt.Errorf("run fargate task: %w", err)
	}

	if len(output.Failures) > 0 {
		return "", fmt.Errorf("fargate task failed to start: %s", aws.ToString(output.Failures[0].Reason))
	}
	if len(output.Tasks) == 0 {
		return "", fmt.Errorf("fargate RunTask returned no tasks")
	}

	return aws.ToString(output.Tasks[0].TaskArn), nil
}

// stopTask stops a task runTask started, for a live session the visitor
// ended early. A task that has already stopped is not an error.
func stopTask(ctx context.Context, cfg regionConfig, taskArn, reason string) error {
	awsCfg, err := config.LoadDefaultConfig(ctx, config.WithRegion(cfg.awsRegion))
	if err != nil {
		return fmt.Errorf("load AWS config: %w", err)
	}
	_, err = ecs.NewFromConfig(awsCfg).StopTask(ctx, &ecs.StopTaskInput{
		Cluster: aws.String(cfg.clusterARN),
		Task:    aws.String(taskArn),
		Reason:  aws.String(reason),
	})
	return err
}
