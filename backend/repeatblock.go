package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"log"
	"net/netip"
	"os"
	"strconv"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

// A site that blocks our browser answers the same way each time, and a blocked
// test is given back, so a visitor could repeat one all day: it costs money and
// uses up everyone's tests for the day. Once a site has blocked the same free
// test repeatBlockLimit times, the visitor is shown the last of those again,
// with a way to run it anyway for someone who has changed their firewall.
//
// "The same" is the exact address, country and visitor. Not the whole site: a
// private page may be refused where the home page opens.
const (
	repeatBlockLimit = 2
	// How long after the last block its answer is shown again. Results stay in
	// S3 for a day.
	repeatBlockMemory = time.Hour
	// The lookup stands before every test, so it gives up quickly and lets the
	// test run.
	repeatBlockTimeout = 1500 * time.Millisecond
)

// repeatBlockKey is the row that counts a visitor's blocks for one address in
// one country, or empty if the visitor can't be told. The address tested is
// only kept as part of a hash.
func repeatBlockKey(remoteAddr, url, region string) string {
	ip, err := clientIP(remoteAddr)
	if err != nil {
		return ""
	}
	address := netip.PrefixFrom(ip, 32)
	if ip.Is6() {
		address = netip.PrefixFrom(ip, 64)
	}
	sum := sha256.Sum256([]byte(address.Masked().String() + "\n" + region + "\n" + url))
	return "blocked#" + hex.EncodeToString(sum[:16])
}

// loadBlocks reads how many times in a row, each within repeatBlockMemory of
// the one before, the test was blocked, and the last one's ID.
func loadBlocks(ctx context.Context, client *dynamodb.Client, table, key string) (int, string, error) {
	out, err := client.GetItem(ctx, &dynamodb.GetItemInput{
		TableName:      aws.String(table),
		Key:            map[string]types.AttributeValue{"id": &types.AttributeValueMemberS{Value: key}},
		ConsistentRead: aws.Bool(true),
	})
	if err != nil {
		return 0, "", err
	}
	count, testID := currentBlocks(out.Item, time.Now())
	return count, testID, nil
}

// currentBlocks reads a row, as nothing once it has expired: DynamoDB can take
// days to remove one.
func currentBlocks(item map[string]types.AttributeValue, now time.Time) (int, string) {
	number := func(name string) int64 {
		v, ok := item[name].(*types.AttributeValueMemberN)
		if !ok {
			return 0
		}
		n, _ := strconv.ParseInt(v.Value, 10, 64)
		return n
	}
	if number("expiresAt") <= now.Unix() {
		return 0, ""
	}
	return int(number("blocks")), attr(item, "testId")
}

// repeatedBlock returns the test to show again, or empty to run a new one. Any
// trouble runs the test.
func repeatedBlock(ctx context.Context, key string) string {
	table := os.Getenv("RATE_LIMIT_TABLE")
	if table == "" || key == "" {
		return ""
	}
	ctx, cancel := context.WithTimeout(ctx, repeatBlockTimeout)
	defer cancel()
	client, err := dynamoClient(ctx)
	if err != nil {
		log.Printf("repeat block: %v", err)
		return ""
	}
	count, testID, err := loadBlocks(ctx, client, table, key)
	if err != nil {
		log.Printf("repeat block: %v", err)
		return ""
	}
	if count < repeatBlockLimit {
		return ""
	}
	return testID
}

// rememberBlock counts a block. It is called once per test (refundFreeTest).
func rememberBlock(ctx context.Context, key, testID string) {
	table := os.Getenv("RATE_LIMIT_TABLE")
	if table == "" || key == "" {
		return
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), repeatBlockTimeout)
	defer cancel()
	client, err := dynamoClient(ctx)
	if err != nil {
		log.Printf("repeat block: %v", err)
		return
	}
	count, _, err := loadBlocks(ctx, client, table, key)
	if err != nil {
		log.Printf("repeat block: %v", err)
		return
	}
	_, err = client.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(table),
		Item: map[string]types.AttributeValue{
			"id":        &types.AttributeValueMemberS{Value: key},
			"blocks":    &types.AttributeValueMemberN{Value: strconv.Itoa(count + 1)},
			"testId":    &types.AttributeValueMemberS{Value: testID},
			"expiresAt": &types.AttributeValueMemberN{Value: strconv.FormatInt(time.Now().Add(repeatBlockMemory).Unix(), 10)},
		},
	})
	if err != nil {
		log.Printf("repeat block: %v", err)
	}
}
