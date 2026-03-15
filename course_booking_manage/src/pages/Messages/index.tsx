import { PageContainer } from '@ant-design/pro-components';
import { Card, Input, Space, Tag, Typography } from 'antd';
import React, { useMemo, useState } from 'react';

const { Title, Text } = Typography;

type MessageItem = {
  id: number;
  sender: 'me' | 'other';
  text: string;
  time: string;
};

type Conversation = {
  id: number;
  name: string;
  role: 'Student' | 'Tutor' | 'Admin';
  course?: string;
  status: 'Online' | 'Offline' | 'Awaiting Reply';
  unread: number;
  lastMessage: string;
  lastTime: string;
  messages: MessageItem[];
};

const initialConversations: Conversation[] = [
  {
    id: 1,
    name: 'Sarah Chen',
    role: 'Student',
    course: 'COMP CO867',
    status: 'Online',
    unread: 2,
    lastMessage:
      'Hey, I`m having trouble with Chapter 4.3. Could you explain the lab instructions?',
    lastTime: '2 min ago',
    messages: [
      {
        id: 1,
        sender: 'other',
        text: 'Hi, I`m having trouble with Chapter 4.3.',
        time: '9:12 AM',
      },
      {
        id: 2,
        sender: 'me',
        text: 'Of course. Which part of the chapter is confusing you?',
        time: '9:14 AM',
      },
      {
        id: 3,
        sender: 'other',
        text: 'Could you explain the lab instructions? I`m not sure what needs to be submitted.',
        time: '9:16 AM',
      },
    ],
  },
  {
    id: 2,
    name: 'Jordan Roberts',
    role: 'Tutor',
    course: 'MATH 1AA3',
    status: 'Awaiting Reply',
    unread: 0,
    lastMessage: 'I uploaded the review sheet and session notes for the student.',
    lastTime: '18 min ago',
    messages: [
      {
        id: 1,
        sender: 'me',
        text: 'Thanks for completing today`s session.',
        time: '10:01 AM',
      },
      {
        id: 2,
        sender: 'other',
        text: 'I uploaded the review sheet and session notes for the student.',
        time: '10:08 AM',
      },
    ],
  },
  {
    id: 3,
    name: 'Admissions Support',
    role: 'Admin',
    status: 'Offline',
    unread: 1,
    lastMessage: 'The student profile has now been activated.',
    lastTime: '1 hr ago',
    messages: [
      {
        id: 1,
        sender: 'me',
        text: 'Can you confirm whether the new student profile is active?',
        time: '8:42 AM',
      },
      {
        id: 2,
        sender: 'other',
        text: 'The student profile has now been activated.',
        time: '8:55 AM',
      },
    ],
  },
  {
    id: 4,
    name: 'Ava Patel',
    role: 'Student',
    course: 'ENG 1F90',
    status: 'Offline',
    unread: 0,
    lastMessage: 'Thank you, that explanation helped a lot.',
    lastTime: 'Yesterday',
    messages: [
      {
        id: 1,
        sender: 'other',
        text: 'Thank you, that explanation helped a lot.',
        time: 'Yesterday',
      },
    ],
  },
];

const statusColorMap: Record<Conversation['status'], string> = {
  Online: 'green',
  Offline: 'default',
  'Awaiting Reply': 'orange',
};

const MessagesPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [conversations, setConversations] =
    useState<Conversation[]>(initialConversations);
  const [selectedId, setSelectedId] = useState<number>(1);

  const filteredConversations = useMemo(() => {
    const term = search.toLowerCase().trim();

    if (!term) {
      return conversations;
    }

    return conversations.filter(
      (conversation) =>
        conversation.name.toLowerCase().includes(term) ||
        conversation.role.toLowerCase().includes(term) ||
        (conversation.course?.toLowerCase().includes(term) ?? false) ||
        conversation.lastMessage.toLowerCase().includes(term),
    );
  }, [search, conversations]);

  const selectedConversation =
    conversations.find((conversation) => conversation.id === selectedId) ??
    filteredConversations[0];

  const handleSelectConversation = (id: number) => {
    setSelectedId(id);

    setConversations((prev) =>
      prev.map((conversation) =>
        conversation.id === id
          ? { ...conversation, unread: 0 }
          : conversation,
      ),
    );
  };

  const handleSend = () => {
    if (!draft.trim() || !selectedConversation) {
      return;
    }

    const newMessage: MessageItem = {
      id: Date.now(),
      sender: 'me',
      text: draft.trim(),
      time: 'Now',
    };

    setConversations((prev) =>
      prev.map((conversation) =>
        conversation.id === selectedConversation.id
          ? {
              ...conversation,
              lastMessage: draft.trim(),
              lastTime: 'Now',
              messages: [...conversation.messages, newMessage],
            }
          : conversation,
      ),
    );

    setDraft('');
  };

  return (
    <PageContainer
      title="Messages"
      subTitle="Messaging demo page"
    >
      <Card>
        <Title level={4}>Messages Demo State</Title>

        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div>
            <Text strong>Search term:</Text>
            <Input
              style={{ marginTop: 8 }}
              placeholder="Search conversations"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div>
            <Text strong>Selected conversation:</Text>
            <div style={{ marginTop: 8 }}>
              {selectedConversation ? selectedConversation.name : 'None selected'}
            </div>
          </div>

          <div>
            <Text strong>Conversation count:</Text>
            <div style={{ marginTop: 8 }}>{filteredConversations.length}</div>
          </div>

          <div>
            <Text strong>Selected role and status:</Text>
            <div style={{ marginTop: 8 }}>
              {selectedConversation ? (
                <Space wrap>
                  <Tag color="blue">{selectedConversation.role}</Tag>
                  {selectedConversation.course ? (
                    <Tag>{selectedConversation.course}</Tag>
                  ) : null}
                  <Tag color={statusColorMap[selectedConversation.status]}>
                    {selectedConversation.status}
                  </Tag>
                </Space>
              ) : (
                'No active conversation'
              )}
            </div>
          </div>

          <div>
            <Text strong>Quick actions for state testing:</Text>
            <div style={{ marginTop: 8 }}>
              <Space wrap>
                {conversations.map((conversation) => (
                  <Tag
                    key={conversation.id}
                    color={conversation.id === selectedId ? 'blue' : 'default'}
                    style={{ cursor: 'pointer' }}
                    onClick={() => handleSelectConversation(conversation.id)}
                  >
                    {conversation.name}
                  </Tag>
                ))}
              </Space>
            </div>
          </div>

          <div>
            <Text strong>Draft message test:</Text>
            <Input
              style={{ marginTop: 8 }}
              placeholder="Type a draft message"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onPressEnter={handleSend}
            />
          </div>

        </Space>
      </Card>
    </PageContainer>
  );
};

export default MessagesPage;