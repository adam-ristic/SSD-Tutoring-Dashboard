import { PageContainer } from '@ant-design/pro-components';
import { Card, Typography } from 'antd';
import React from 'react';

const MessagesPage: React.FC = () => {
  return (
    <PageContainer title="Messages" subTitle="Messaging UI Implementation page">
      <Card>
        <Typography.Title level={4}>Messages</Typography.Title>
        <p>This is the messaging page placeholder.</p>
      </Card>
    </PageContainer>
  );
};

export default MessagesPage;