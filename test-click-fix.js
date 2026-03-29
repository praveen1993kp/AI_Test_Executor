/**
 * Test script to verify CRM/SFA button click fix
 * This runs the Leaftaps scenario with the alert dismissal changes
 */

const API_BASE = 'http://localhost:3000/api';

const gherkinFeature = `
Feature: Create Lead in Leaftaps Application
  As a user
  I want to create a new lead
  So that I can manage lead information
  
  @smoke @createlead
  Scenario: Verify user can create a new lead successfully
    Given I navigate to Leaftaps application
    When I enter username as "Democsr2"
    And I enter password as "crmsfa"
    And I click the login button
    When I click on the "CRM/SFA" link
    And I click on the "Leads" tab
    And I click on the "Create Lead" link
    When I enter the Company Name as "TestLeaf" inside main container
    And I enter the First name as "Sankar"
    And I enter the Last name as "Govindharaj"
    And I select the Source as "Employee"
    And I select the Marketing Campaign as "Automobile"
    And I click the Create Lead button
    Then I should verify the Status is displayed as "Assigned"
`;

/**
 * Run the test execution
 */
async function runTest() {
  console.log('🚀 Starting Leaftaps automation test with click fix...\n');
  
  try {
    // Step 1: Create execution
    console.log('📝 Creating test execution...');
    const createResponse = await fetch(`${API_BASE}/execution/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Leaftaps Login and CRM Click Test',
        description: 'Testing CRM/SFA button click after alert dismissal',
        featureContent: gherkinFeature,
        baseUrl: 'http://leaftaps.com/opentaps',
        browserConfig: {
          headless: false,
          viewportWidth: 1280,
          viewportHeight: 720,
          traceEnabled: true,
          recordVideo: true,
        },
        tags: ['@smoke', '@createlead'],
      }),
    });

    if (!createResponse.ok) {
      const error = await createResponse.text();
      console.error(`❌ Failed to create execution: ${createResponse.status}`);
      console.error(error);
      return;
    }

    const createData = await createResponse.json();
    const executionId = createData.data?.id || createData.execution?.id;
    
    if (!executionId) {
      console.error('❌ No execution ID returned');
      console.error(JSON.stringify(createData, null, 2));
      return;
    }

    console.log(`✅ Execution created: ${executionId}\n`);

    // Step 2: Monitor execution
    console.log('🔍 Monitoring execution progress...');
    let isComplete = false;
    let lastStatus = null;
    const maxWaitTime = 5 * 60 * 1000; // 5 minutes
    const startTime = Date.now();

    while (!isComplete && (Date.now() - startTime) < maxWaitTime) {
      const statusResponse = await fetch(`${API_BASE}/execution/${executionId}/status`);
      
      if (!statusResponse.ok) {
        console.error(`❌ Failed to get status: ${statusResponse.status}`);
        break;
      }

      const statusData = await statusResponse.json();
      lastStatus = statusData.data || statusData.status || statusData;

      console.log(`\n⏱️  Status: ${lastStatus?.status || 'unknown'}`);
      console.log(`   Completed: ${lastStatus?.completedSteps || 0}`);
      console.log(`   Failed: ${lastStatus?.failedSteps || 0}`);
      
      if (lastStatus?.currentStep) {
        console.log(`   Current Step: ${lastStatus.currentStep.description}`);
      }

      isComplete = (lastStatus?.status === 'completed' || 
                   lastStatus?.status === 'failed' || 
                   lastStatus?.status === 'cancelled');

      if (!isComplete) {
        // Wait 2 seconds before next check
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    // Step 3: Get full execution details
    console.log('\n\n📊 Final Execution Results:');
    const detailResponse = await fetch(`${API_BASE}/execution/${executionId}`);
    
    if (detailResponse.ok) {
      const detailData = await detailResponse.json();
      const execution = detailData.data || detailData.execution || detailData;
      
      console.log(`\n✅ Overall Status: ${execution.status}`);
      console.log(`   Passed: ${execution.summary?.passed || 0}`);
      console.log(`   Failed: ${execution.summary?.failed || 0}`);
      console.log(`   Duration: ${execution.summary?.duration || 0}ms`);
      
      // Show details of each step or item
      const items = execution.items || execution.steps || [];
      if (items && items.length > 0) {
        console.log('\n📋 Scenario execution:');
        items.forEach((item, itemIndex) => {
          const itemIcon = item.status === 'passed' ? '✅' : item.status === 'failed' ? '❌' : '⏳';
          console.log(`   ${itemIndex + 1}. ${itemIcon} ${item.name || item.description || 'Scenario'}`);
          
          if (item.steps && item.steps.length > 0) {
            item.steps.forEach((step, stepIndex) => {
              const stepIcon = step.status === 'passed' ? '  ✅' : step.status === 'failed' ? '  ❌' : '  ⏳';
              console.log(`      ${stepIcon} ${step.description || step.text}`);
              if (step.error) {
                console.log(`         Error: ${step.error}`);
              }
            });
          }
        });
      }

      // Check if click step passed
      let clickStepFound = false;
      let clickStepPassed = false;
      
      if (execution.items) {
        for (const item of execution.items) {
          if (item.steps) {
            for (const step of item.steps) {
              if (step.description?.includes('CRM/SFA')) {
                clickStepFound = true;
                clickStepPassed = step.status === 'passed';
                break;
              }
            }
          }
        }
      }
      
      if (clickStepPassed) {
        console.log('\n🎉 SUCCESS: CRM/SFA button was clicked successfully!');
      } else if (clickStepFound) {
        console.log('\n❌ FAILURE: CRM/SFA click step failed or did not complete');
      } else {
        console.log('\n⚠️  WARNING: CRM/SFA click step not found in execution');
      }
    }

    console.log(`\n📁 Artifacts: http://localhost:3000/api/execution/${executionId}/artifacts`);
    console.log(`📊 Full Report: http://localhost:3000/api/execution/${executionId}`);

  } catch (error) {
    console.error('❌ Test execution error:');
    console.error(error);
  }
}

// Run the test
runTest().catch(console.error);
